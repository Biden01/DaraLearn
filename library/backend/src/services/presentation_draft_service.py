"""
Template auto-pick and editable drafts of AI presentations.

pick_template   - when the teacher did not choose a design, choose one from
                  the subject (any language the form is filled in) and topic.
normalize_data  - bring AI / editor slide lists to the shape the builders
                  understand: title, content and two_column slides.
build_pptx      - lay the slides out in the template (or the plain design).
save_draft      - store slides + template + the built .pptx for a presentation.
"""
import random
import re
import uuid
from io import BytesIO
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core import storage
from src.models.presentation_draft import PresentationDraft
from src.models.presentation_template import PresentationTemplate

# Subject words a teacher may type (Kazakh, Russian, English) -> the subject
# label used on templates.
SUBJECT_ALIASES = {
    "Математика": ["математ", "алгебр", "геометр", "math", "есеп", "сан"],
    "Информатика": ["информат", "computer", "программ", "python", "it ", "компьютер"],
    "Тарих": ["тарих", "истор", "history"],
    "Ағылшын тілі": ["ағылшын", "англ", "english"],
    "Биология": ["биолог", "biology", "жаратылыстан", "естествозн"],
    "География": ["географ", "geograph"],
    "Химия": ["хими", "chem"],
}
FALLBACK_SUBJECTS = {
    # no own templates yet: borrow the closest look
    "Физика": ["физик", "physic"],
}


def _subject_label(text: str) -> str | None:
    t = f" {text.lower()} "
    for label, keys in SUBJECT_ALIASES.items():
        if any(k in t for k in keys):
            return label
    for _label, keys in FALLBACK_SUBJECTS.items():
        if any(k in t for k in keys):
            return "Информатика"  # science-looking designs
    return None


def _words(text: str) -> set[str]:
    return {w for w in re.findall(r"[\wҚқҒғҮүҰұӨөӘәІіҢңҺһ]{4,}", (text or "").lower())}


async def pick_template(db: AsyncSession, subject: str, topic: str = "", seed: str | None = None) -> int | None:
    """Best active template for the request, or None if there are none."""
    templates = (
        await db.scalars(select(PresentationTemplate).where(PresentationTemplate.is_active.is_(True)))
    ).all()
    if not templates:
        return None
    label = _subject_label(f"{subject} {topic}")
    topic_words = _words(topic)

    def score(t: PresentationTemplate) -> float:
        subjects = [x.strip().lower() for x in (t.subject or "").split(",")]
        sc = 0.0
        if label and label.lower() in subjects:
            sc += 10
        elif label and any(label.lower() in x for x in subjects):
            sc += 6
        elif "жалпы" in subjects:
            sc += 2
        # a ready deck about the same topic is the best fit of all
        sc += 3 * len(topic_words & _words(f"{t.name} {t.description or ''}"))
        return sc

    best = max(score(t) for t in templates)
    top = [t for t in templates if score(t) == best]
    rnd = random.Random(seed or f"{subject}|{topic}")
    return rnd.choice(top).id


def parse_template_choice(raw: str | None) -> tuple[bool, int | None]:
    """Form value -> (auto, template_id). '' / None / 'auto' -> auto pick;
    'none' -> plain design; a number -> that template."""
    v = (raw or "").strip().lower()
    if v in ("", "auto"):
        return True, None
    if v in ("none", "0", "standard"):
        return False, None
    if v.isdigit():
        return False, int(v)
    return True, None


# ------------------------------------------------------------------- slides

def _lines(v) -> list[str]:
    if v is None:
        return []
    if isinstance(v, str):
        return [x.strip() for x in v.split("\n") if x.strip()]
    return [str(x).strip() for x in v if str(x).strip()]


def normalize_slide(raw: dict) -> dict:
    kind = (raw or {}).get("type", "content")
    title = str(raw.get("title", "") or "").strip()
    if kind == "title":
        return {"type": "title", "title": title, "subtitle": str(raw.get("subtitle", "") or "").strip()}
    if kind == "two_column":
        return {"type": "two_column", "title": title, "left_content": _lines(raw.get("left_content")),
                "right_content": _lines(raw.get("right_content"))}
    content = _lines(raw.get("content")) or _lines(raw.get("description")) or _lines(raw.get("text"))
    return {"type": "content", "title": title, "content": content}


def normalize_data(data: dict) -> dict:
    slides = [normalize_slide(s) for s in (data or {}).get("slides", []) if isinstance(s, dict)]
    return {**{k: v for k, v in (data or {}).items() if k != "slides"}, "slides": slides}


async def build_pptx(db: AsyncSession, template_id: int | None, data: dict) -> BytesIO:
    if template_id:
        from src.services.presentation_template_service import active_template_path
        from src.services.template_fill_service import fill_template
        return fill_template(await active_template_path(db, template_id), data)
    from src.services.presentation_service import presentation_service
    return presentation_service.create_presentation(data)


def write_source(pptx: BytesIO) -> str:
    """Store a built .pptx; returns the path relative to the backend dir."""
    storage.PRESENTATION_SOURCE_DIR.mkdir(parents=True, exist_ok=True)
    path = storage.PRESENTATION_SOURCE_DIR / f"{uuid.uuid4()}.pptx"
    path.write_bytes(pptx.getvalue())
    return str(path.relative_to(storage.UPLOAD_DIR.parent))


async def save_draft(db: AsyncSession, presentation_id: int, template_id: int | None, data: dict,
                     source_path: str, subject: str | None = None, grade: str | None = None) -> PresentationDraft:
    draft = await db.get(PresentationDraft, presentation_id)
    old_source = draft.source_path if draft else None
    if draft is None:
        draft = PresentationDraft(presentation_id=presentation_id)
        db.add(draft)
    draft.template_id = template_id
    draft.data = normalize_data(data)
    draft.source_path = source_path
    if subject is not None:
        draft.subject = subject
    if grade is not None:
        draft.grade = grade
    await db.flush()
    if old_source and old_source != source_path:
        Path(old_source).unlink(missing_ok=True)
    return draft
