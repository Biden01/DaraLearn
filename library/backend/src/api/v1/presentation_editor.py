"""
Slide editor for AI-generated presentations (owner only).

  GET  /present/presentations/{id}/draft          slides + template to edit
  PUT  /present/presentations/{id}/draft          save; rebuilds the .pptx and
                                                  converts it to images again
  POST /present/presentations/{id}/slides/rewrite AI rewrites one slide by the
                                                  teacher's instruction (not saved)
  GET  /present/presentations/{id}/file           download the current .pptx
"""
import json
import logging
import re
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_user, get_db
from src.models.presentation import Presentation, PresentationStatus
from src.models.presentation_draft import PresentationDraft
from src.models.user import User
from src.schemas.present import PresentationResponse
from src.services.presentation_draft_service import (
    build_pptx,
    normalize_data,
    normalize_slide,
    save_draft,
    write_source,
)
from src.services.slide_conversion_service import process_presentation

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_SLIDES = 40
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


class Slide(BaseModel):
    type: str = Field("content", pattern="^(title|content|two_column)$")
    title: str = Field("", max_length=300)
    subtitle: str | None = Field(None, max_length=500)
    content: list[str] | None = None
    left_content: list[str] | None = None
    right_content: list[str] | None = None


class Draft(BaseModel):
    template_id: int | None = None
    title: str | None = Field(None, max_length=300)
    slides: list[Slide]


class DraftResponse(BaseModel):
    presentation_id: int
    title: str
    template_id: int | None
    subject: str | None
    grade: str | None
    status: str
    slides: list[dict]


class RewriteRequest(BaseModel):
    slide: Slide
    instruction: str = Field(..., min_length=2, max_length=1000)
    model: str = "gemini-2.5-flash"


async def _owned(db: AsyncSession, presentation_id: int, user: User) -> Presentation:
    p = await db.get(Presentation, presentation_id)
    if p is None or p.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    return p


async def _draft(db: AsyncSession, presentation_id: int) -> PresentationDraft:
    d = await db.get(PresentationDraft, presentation_id)
    if d is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_editable")
    return d


def _response(p: Presentation, d: PresentationDraft) -> DraftResponse:
    return DraftResponse(presentation_id=p.id, title=p.title, template_id=d.template_id, subject=d.subject,
                         grade=d.grade, status=p.status.value, slides=normalize_data(d.data)["slides"])


@router.get("/presentations/{presentation_id}/draft", response_model=DraftResponse)
async def get_draft(presentation_id: int, db: AsyncSession = Depends(get_db),
                    current_user: User = Depends(get_current_user)):
    p = await _owned(db, presentation_id, current_user)
    return _response(p, await _draft(db, presentation_id))


@router.put("/presentations/{presentation_id}/draft", response_model=PresentationResponse)
async def save(presentation_id: int, body: Draft, background_tasks: BackgroundTasks,
               db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    p = await _owned(db, presentation_id, current_user)
    d = await _draft(db, presentation_id)
    if p.status == PresentationStatus.PROCESSING:
        raise HTTPException(status.HTTP_409_CONFLICT, "still_processing")
    if not body.slides:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Кемінде бір слайд керек")
    if len(body.slides) > MAX_SLIDES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Ең көбі {MAX_SLIDES} слайд")

    data = normalize_data({**(d.data or {}), "slides": [s.model_dump(exclude_none=True) for s in body.slides]})
    if body.title and body.title.strip():
        p.title = body.title.strip()
        data["title"] = p.title
    try:
        pptx = await build_pptx(db, body.template_id, data)
    except Exception as e:  # unknown / hidden template, broken file
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    source = write_source(pptx)
    await save_draft(db, p.id, body.template_id, data, source)
    p.status = PresentationStatus.PROCESSING
    p.error_message = None
    await db.commit()
    await db.refresh(p)
    background_tasks.add_task(process_presentation, p.id, source)
    return PresentationResponse.from_model(p, slide_urls=[])


REWRITE_PROMPT = """Сен — мұғалімге презентация жасауға көмектесетін көмекшісің.
Төмендегі бір слайдты мұғалімнің нұсқауы бойынша қайта жаз.
Пән: {subject}. Сынып: {grade}. Презентация тақырыбы: {topic}.
Слайдтың тілін сақта (мұғалім басқа тіл сұрамаса).

Қазіргі слайд (JSON):
{slide}

Мұғалімнің нұсқауы: {instruction}

Тек JSON қайтар, басқа мәтін жазба. Пішімі:
{{"type": "title" | "content" | "two_column", "title": "...", "subtitle": "...", "content": ["..."],
"left_content": ["..."], "right_content": ["..."]}}
content тармақтары қысқа болсын (бір тармақ — бір сөйлем), 3–6 тармақ."""


@router.post("/presentations/{presentation_id}/slides/rewrite")
async def rewrite_slide(presentation_id: int, body: RewriteRequest, db: AsyncSession = Depends(get_db),
                        current_user: User = Depends(get_current_user)):
    p = await _owned(db, presentation_id, current_user)
    d = await _draft(db, presentation_id)
    from src.services.ai_service import ai_service

    prompt = REWRITE_PROMPT.format(subject=d.subject or "—", grade=d.grade or "—", topic=p.title,
                                   slide=json.dumps(body.slide.model_dump(exclude_none=True), ensure_ascii=False),
                                   instruction=body.instruction)
    try:
        result = await ai_service.chat(message=prompt, history=None, model=body.model,
                                       system_instruction="Return ONLY valid JSON.")
        raw = re.sub(r"```(json)?", "", result["text"]).strip()
        m = re.search(r"\{[\s\S]*\}", raw)
        slide = normalize_slide(json.loads(m.group() if m else raw))
    except Exception as e:
        logger.error("slide rewrite failed: %s", e)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_failed")
    return {"slide": slide}


@router.get("/presentations/{presentation_id}/file")
async def download(presentation_id: int, db: AsyncSession = Depends(get_db),
                   current_user: User = Depends(get_current_user)):
    p = await _owned(db, presentation_id, current_user)
    d = await _draft(db, presentation_id)
    path = Path(d.source_path or "")
    if not d.source_path or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Файл табылмады")
    safe = re.sub(r"[^\w\- ]", "", p.title).strip().replace(" ", "_") or "presentation"
    return FileResponse(path, media_type=PPTX, filename=f"{safe}.pptx")
