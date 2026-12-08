"""Презентации, сделанные ИИ: генерация, черновик слайдов, правка, шаблоны оформления.

Генерация: ИИ пишет слайды (JSON) → раскладываем их в шаблон (.pptx от модератора) или в простой дизайн →
сохраняем черновик (library.presentation_drafts) и исходник → в фоне режем на картинки (slides.process).
Правка: учитель меняет текст/порядок/шаблон → пересборка → снова картинки. ИИ может переписать один слайд.
Шаблоны: модератор загружает .pptx (макеты с плейсхолдерами), сервер рисует превью; учитель выбирает
шаблон или «авто» — подбор по предмету и теме.
"""
import random
import re
import shutil
import uuid
from io import BytesIO
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import SessionLocal, get_db
from app.modules.library import slides
from app.modules.library.ai_tools import SYSTEM, ask_json
from app.modules.library.billing import moderator
from app.modules.library.deps import data_dir, teacher
from app.modules.library.models import Presentation, PresentationDraft, PresentationTemplate
from app.modules.library.present import _out, own
from app.modules.school.models import User

router = APIRouter(prefix="/library/present", tags=["library"])

MAX_SLIDES = 40
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
LANG = {"kk": "на казахском языке", "ru": "на русском языке"}

# ---------- подбор шаблона

SUBJECT_ALIASES = {
    "Математика": ["математ", "алгебр", "геометр", "math", "есеп", "сан"],
    "Информатика": ["информат", "computer", "программ", "python", "компьютер", "физик", "physic"],
    "Тарих": ["тарих", "истор", "history"],
    "Ағылшын тілі": ["ағылшын", "англ", "english"],
    "Биология": ["биолог", "biology", "жаратылыстан", "естествозн"],
    "География": ["географ", "geograph"],
    "Химия": ["хими", "chem"],
}


def _label(text: str) -> str | None:
    t = f" {text.lower()} "
    return next((label for label, keys in SUBJECT_ALIASES.items() if any(k in t for k in keys)), None)


def _words(text: str) -> set[str]:
    return set(re.findall(r"[\wҚқҒғҮүҰұӨөӘәІіҢңҺһ]{4,}", (text or "").lower()))


def pick_template(db: Session, subject: str, topic: str, seed: str) -> int | None:
    templates = list(db.scalars(select(PresentationTemplate).where(PresentationTemplate.is_active.is_(True))))
    if not templates:
        return None
    label, topic_words = _label(f"{subject} {topic}"), _words(topic)

    def score(t: PresentationTemplate) -> float:
        subjects = [x.strip().lower() for x in (t.subject or "").split(",")]
        sc = 10 if label and label.lower() in subjects else 6 if label and any(label.lower() in x for x in subjects) \
            else 2 if "жалпы" in subjects else 0
        return sc + 3 * len(topic_words & _words(f"{t.name} {t.description or ''}"))

    best = max(score(t) for t in templates)
    return random.Random(seed).choice([t for t in templates if score(t) == best]).id


def template_path(db: Session, tid: int) -> Path:
    t = db.get(PresentationTemplate, tid)
    path = data_dir() / t.file_path if t and t.is_active and ".." not in t.file_path else None
    if not path or not path.is_file():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "template_not_found")
    return path


# ---------- слайды

def _lines(v) -> list[str]:
    if v is None:
        return []
    if isinstance(v, str):
        return [x.strip() for x in v.split("\n") if x.strip()]
    return [str(x).strip() for x in v if str(x).strip()] if isinstance(v, list) else []


def normalize_slide(raw: dict) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    kind, title = raw.get("type", "content"), str(raw.get("title") or "").strip()
    if kind == "title":
        return {"type": "title", "title": title, "subtitle": str(raw.get("subtitle") or "").strip()}
    if kind == "two_column":
        return {"type": "two_column", "title": title, "left_content": _lines(raw.get("left_content")),
                "right_content": _lines(raw.get("right_content"))}
    return {"type": "content", "title": title,
            "content": _lines(raw.get("content")) or _lines(raw.get("description")) or _lines(raw.get("text"))}


def normalize(data: dict) -> dict:
    data = data if isinstance(data, dict) else {}
    return {**{k: v for k, v in data.items() if k != "slides"},
            "slides": [normalize_slide(s) for s in data.get("slides", []) if isinstance(s, dict)][:MAX_SLIDES]}


def plain_pptx(data: dict) -> BytesIO:
    """Простой дизайн, когда шаблонов нет или учитель выбрал «без шаблона»."""
    from pptx import Presentation as Pptx
    from pptx.dml.color import RGBColor
    from pptx.util import Inches, Pt

    navy = RGBColor(0x1E, 0x3A, 0x5F)
    prs = Pptx()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)

    def fill(ph, items, size):
        tf = ph.text_frame
        tf.clear()
        for i, item in enumerate(items or [""]):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.text = item
            p.font.size = Pt(size)

    for s in data.get("slides", []):
        if s["type"] == "title":
            slide = prs.slides.add_slide(prs.slide_layouts[0])
            slide.shapes.title.text = s["title"]
            slide.placeholders[1].text = s.get("subtitle", "")
        elif s["type"] == "two_column":
            slide = prs.slides.add_slide(prs.slide_layouts[3])
            slide.shapes.title.text = s["title"]
            fill(slide.placeholders[1], s["left_content"], 18)
            fill(slide.placeholders[2], s["right_content"], 18)
        else:
            slide = prs.slides.add_slide(prs.slide_layouts[1])
            slide.shapes.title.text = s["title"]
            fill(slide.placeholders[1], s["content"], 22 if len(s["content"]) <= 5 else 18)
        for p in slide.shapes.title.text_frame.paragraphs:
            p.font.bold, p.font.color.rgb = True, navy
    out = BytesIO()
    prs.save(out)
    out.seek(0)
    return out


def build(db: Session, tid: int | None, data: dict, author: str | None = None) -> BytesIO:
    """Собрать .pptx (шаблон или простой дизайн) и поставить на каждый слайд знак «DaraUstaz × ФИО автора»
    (watermark.py). author — имя учителя-владельца презентации."""
    from app.modules.library.watermark import add_watermark
    if tid:
        from app.modules.library.template_fill import fill_template
        try:
            return add_watermark(fill_template(template_path(db, tid), data), author)
        except ValueError as e:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    return add_watermark(plain_pptx(data), author)


def write_source(pptx: BytesIO) -> str:
    rel = f"uploads/presentation_sources/{uuid.uuid4()}.pptx"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(pptx.getvalue())
    return rel


def save_draft(db: Session, p: Presentation, tid: int | None, data: dict, source: str, **extra) -> PresentationDraft:
    d = db.get(PresentationDraft, p.id)
    old = d.source_path if d else None
    if d is None:
        d = PresentationDraft(presentation_id=p.id)
        db.add(d)
    d.template_id, d.data, d.source_path = tid, normalize(data), source
    for k, v in extra.items():
        setattr(d, k, v)
    if old and old != source and old.startswith("uploads/") and ".." not in old:
        (data_dir() / old).unlink(missing_ok=True)
    return d


# ---------- генерация

class GenIn(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    grade: str = Field(min_length=1, max_length=50)
    topic: str = Field(min_length=2, max_length=300)
    lang: str = Field("kk", pattern="^(kk|ru)$")
    slides: int = Field(10, ge=4, le=25)
    template: str = Field("auto", pattern=r"^(auto|none|\d+)$")  # авто-подбор | простой дизайн | id шаблона
    notes: str | None = Field(None, max_length=1000)  # пожелания учителя


def deck_prompt(b: GenIn) -> str:
    return f"""Предмет: {b.subject}
Класс: {b.grade}
Тема урока: {b.topic}
{f"Пожелания учителя: {b.notes}" if b.notes else ""}
Пиши {LANG[b.lang]}.

Составь презентацию к уроку из {b.slides} слайдов: титульный, цели урока, объяснение темы по шагам с примерами,
сравнение (two_column), задания для класса, итог и рефлексия. На слайде 3–6 коротких пунктов, один пункт — одна мысль.
JSON: {{"title": str, "slides": [{{"type": "title", "title": str, "subtitle": str}} |
{{"type": "content", "title": str, "content": [str]}} |
{{"type": "two_column", "title": str, "left_content": [str], "right_content": [str]}}]}}"""


@router.post("/presentations/generate", status_code=status.HTTP_201_CREATED)
def generate(body: GenIn, background: BackgroundTasks, user: User = Depends(teacher),
             db: Session = Depends(get_db)) -> dict:
    if body.template.isdigit():
        tid = int(body.template)
        template_path(db, tid)  # проверка до траты кредитов
    else:
        tid = pick_template(db, body.subject, body.topic, f"{user.id}|{body.topic}") if body.template == "auto" else None
    data = normalize(ask_json(db, user, "presentation", SYSTEM,
                                    [{"role": "user", "content": deck_prompt(body)}]))
    if not data["slides"]:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_bad_json")
    source = write_source(build(db, tid, data, user.name))
    p = Presentation(owner_id=user.id, title=str(data.get("title") or body.topic)[:300], source=slides.AI,
                     status=slides.PROCESSING, slide_image_paths=[])
    db.add(p)
    db.flush()
    save_draft(db, p, tid, data, source, subject=body.subject, grade=body.grade)
    db.commit()
    background.add_task(slides.process, p.id, source)
    return _out(p)


# ---------- черновик и правка

def _draft(db: Session, pid: int) -> PresentationDraft:
    d = db.get(PresentationDraft, pid)
    if d is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_editable")  # загруженный файл, а не ИИ
    return d


@router.get("/presentations/{pid}/draft")
def draft(pid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    p = own(db, user, pid)
    d = _draft(db, pid)
    return {"presentation_id": p.id, "title": p.title, "template_id": d.template_id, "subject": d.subject,
            "grade": d.grade, "status": slides_status(p), "slides": normalize(d.data)["slides"]}


def slides_status(p: Presentation) -> str:
    return (p.status or "").lower()


class SlideIn(BaseModel):
    type: str = Field("content", pattern="^(title|content|two_column)$")
    title: str = Field("", max_length=300)
    subtitle: str | None = Field(None, max_length=500)
    content: list[str] | None = None
    left_content: list[str] | None = None
    right_content: list[str] | None = None


class DraftIn(BaseModel):
    template_id: int | None = None
    title: str | None = Field(None, max_length=300)
    slides: list[SlideIn] = Field(min_length=1, max_length=MAX_SLIDES)


@router.put("/presentations/{pid}/draft")
def save(pid: int, body: DraftIn, background: BackgroundTasks, user: User = Depends(teacher),
         db: Session = Depends(get_db)) -> dict:
    p = own(db, user, pid)
    d = _draft(db, pid)
    if slides_status(p) == "processing":
        raise HTTPException(status.HTTP_409_CONFLICT, "still_processing")
    data = normalize({**(d.data or {}), "slides": [s.model_dump(exclude_none=True) for s in body.slides]})
    if body.title and body.title.strip():
        p.title = data["title"] = body.title.strip()
    source = write_source(build(db, body.template_id, data, user.name))
    save_draft(db, p, body.template_id, data, source)
    p.status, p.error_message = slides.PROCESSING, None
    db.commit()
    background.add_task(slides.process, p.id, source)
    return _out(p)


class RewriteIn(BaseModel):
    slide: SlideIn
    instruction: str = Field(min_length=2, max_length=1000)


@router.post("/presentations/{pid}/slides/rewrite")
def rewrite(pid: int, body: RewriteIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """ИИ переписывает один слайд по просьбе учителя; не сохраняет — учитель решает сам."""
    import json
    p = own(db, user, pid)
    d = _draft(db, pid)
    msg = (f"Предмет: {d.subject or '—'}. Класс: {d.grade or '—'}. Тема презентации: {p.title}.\n"
           f"Перепиши этот слайд по просьбе учителя, сохрани язык слайда (если учитель не просит другой).\n"
           f"Слайд: {json.dumps(body.slide.model_dump(exclude_none=True), ensure_ascii=False)}\n"
           f"Просьба учителя: {body.instruction}\n"
           "Верни слайд в том же JSON-формате (type, title, subtitle | content | left_content, right_content); "
           "3–6 коротких пунктов.")
    return {"slide": normalize_slide(ask_json(db, user, "slide_rewrite", SYSTEM,
                                                     [{"role": "user", "content": msg}]))}


@router.get("/presentations/{pid}/file")
def download(pid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> FileResponse:
    p = own(db, user, pid)
    d = db.get(PresentationDraft, pid)
    rel = d.source_path if d else None
    path = data_dir() / rel if rel and ".." not in rel else None
    if not path or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    name = re.sub(r"[^\w\- ]+", "", p.title).strip()[:80] or "presentation"
    return FileResponse(path, media_type=PPTX,
                        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}.pptx"})


# ---------- шаблоны

def _preview(t: PresentationTemplate) -> str | None:
    return f"/media/{t.preview_path}" if t.preview_path else None


@router.get("/templates")
def templates(user: User = Depends(teacher), db: Session = Depends(get_db)) -> list[dict]:
    return [{"id": t.id, "name": t.name, "subject": t.subject, "description": t.description, "preview": _preview(t)}
            for t in db.scalars(select(PresentationTemplate).where(PresentationTemplate.is_active.is_(True))
                                .order_by(PresentationTemplate.sort_order, PresentationTemplate.id))]


def _admin_out(t: PresentationTemplate) -> dict:
    return {"id": t.id, "name": t.name, "subject": t.subject, "description": t.description, "preview": _preview(t),
            "is_active": t.is_active, "sort_order": t.sort_order, "layout_count": t.layout_count,
            "original_filename": t.original_filename}


def _check_pptx(file: UploadFile) -> tuple[str, int]:
    from pptx import Presentation as Pptx
    if not (file.filename or "").lower().endswith(".pptx"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "pptx_only")
    data = file.file.read(30 * 1024 * 1024 + 1)
    if len(data) > 30 * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")
    try:
        prs = Pptx(BytesIO(data))
        from app.modules.library.template_fill import find_layouts
        find_layouts(prs)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    except Exception:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_pptx")
    rel = f"uploads/presentation_templates/{uuid.uuid4()}.pptx"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return rel, len(prs.slide_layouts)


def render_preview(tid: int) -> None:
    """Фон: один образцовый слайд шаблона → PNG (тот же LibreOffice → PDF → PNG)."""
    from pptx import Presentation as Pptx
    from pptx.enum.shapes import PP_PLACEHOLDER
    with SessionLocal() as db:
        t = db.get(PresentationTemplate, tid)
        if not t:
            return
        out = (data_dir() / "media" / "presentation_templates" / str(tid)).resolve()
        work = out / f"_work_{uuid.uuid4().hex}"
        work.mkdir(parents=True, exist_ok=True)
        try:
            prs = Pptx(str(data_dir() / t.file_path))
            if len(prs.slides) == 0:
                slide = prs.slides.add_slide(prs.slide_layouts[0])
                for ph in slide.placeholders:
                    kind = ph.placeholder_format.type
                    if kind in (PP_PLACEHOLDER.TITLE, PP_PLACEHOLDER.CENTER_TITLE):
                        ph.text = "Сабақтың тақырыбы"
                    elif kind == PP_PLACEHOLDER.SUBTITLE:
                        ph.text = "Пән · 7-сынып"
            sample = work / "sample.pptx"
            prs.save(str(sample))
            first = slides._pdf_to_pngs(slides._pptx_to_pdf(sample, work), work)[0]
            for old in out.glob("preview_*.png"):
                old.unlink(missing_ok=True)
            name = f"preview_{uuid.uuid4().hex[:8]}.png"
            shutil.move(str(first), str(out / name))
            t.preview_path = f"presentation_templates/{tid}/{name}"
            db.commit()
        except Exception:
            slides.log.exception("template preview failed for %s", tid)
        finally:
            shutil.rmtree(work, ignore_errors=True)


@router.get("/admin/templates")
def admin_templates(user: User = Depends(moderator), db: Session = Depends(get_db)) -> list[dict]:
    return [_admin_out(t) for t in db.scalars(select(PresentationTemplate)
                                              .order_by(PresentationTemplate.sort_order, PresentationTemplate.id))]


@router.post("/admin/templates", status_code=status.HTTP_201_CREATED)
def admin_create(background: BackgroundTasks, file: UploadFile = File(...),
                 name: str = Form(..., min_length=1, max_length=150), subject: str = Form("", max_length=100),
                 description: str = Form("", max_length=2000), user: User = Depends(moderator),
                 db: Session = Depends(get_db)) -> dict:
    rel, layouts = _check_pptx(file)
    t = PresentationTemplate(name=name.strip(), subject=subject.strip() or None, description=description.strip() or None,
                             file_path=rel, original_filename=(file.filename or "")[:300], layout_count=layouts,
                             is_active=True, sort_order=0, created_by_id=user.id)
    db.add(t)
    db.commit()
    background.add_task(render_preview, t.id)
    return _admin_out(t)


class TemplatePatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=150)
    subject: str | None = Field(None, max_length=100)
    description: str | None = Field(None, max_length=2000)
    is_active: bool | None = None
    sort_order: int | None = None


def _template(db: Session, tid: int) -> PresentationTemplate:
    t = db.get(PresentationTemplate, tid)
    if not t:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return t


@router.patch("/admin/templates/{tid}")
def admin_update(tid: int, body: TemplatePatch, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    t = _template(db, tid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(t, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return _admin_out(t)


@router.post("/admin/templates/{tid}/file")
def admin_replace_file(tid: int, background: BackgroundTasks, file: UploadFile = File(...),
                       user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    t = _template(db, tid)
    old = t.file_path
    t.file_path, t.layout_count = _check_pptx(file)
    t.original_filename = (file.filename or "")[:300]
    db.commit()
    if old.startswith("uploads/") and ".." not in old:
        (data_dir() / old).unlink(missing_ok=True)
    background.add_task(render_preview, t.id)
    return _admin_out(t)


@router.delete("/admin/templates/{tid}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete(tid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> None:
    t = _template(db, tid)
    path = t.file_path
    db.delete(t)
    db.commit()
    shutil.rmtree(data_dir() / "media" / "presentation_templates" / str(tid), ignore_errors=True)
    if path.startswith("uploads/") and ".." not in path:
        (data_dir() / path).unlink(missing_ok=True)
