"""
Presentation creation endpoints: upload a PDF/PPTX or generate one via AI,
then convert it into slide images (slide_conversion_service) that a
classroom display can render.

Session/WebSocket/QR-pairing endpoints for actually *showing* a presentation
live in a separate router (present_sessions.py) added by another workstream -
intentionally not in this file, to avoid both touching the same router.
"""
import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_user, get_db
from src.core import storage
from src.models.presentation import Presentation, PresentationSource, PresentationStatus
from src.models.user import User
from src.schemas.present import PresentationResponse
from src.services.slide_conversion_service import process_presentation

router = APIRouter()
logger = logging.getLogger(__name__)


def _slide_urls(presentation: Presentation) -> list[str]:
    # ?v= changes when slides are rebuilt (editor), so browsers don't show old images
    v = int(presentation.updated_at.timestamp()) if presentation.updated_at else 0
    return [f"/media/{path}?v={v}" for path in presentation.slide_image_paths]


@router.post("/presentations/upload", response_model=PresentationResponse)
async def upload_presentation(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload a PDF or PPTX and kick off slide-image conversion in the background."""
    try:
        relative_path = await storage.save_presentation_source(file)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    presentation = Presentation(
        owner_id=current_user.id,
        title=title or (file.filename or "Presentation"),
        source=PresentationSource.UPLOAD,
        original_filename=file.filename,
        status=PresentationStatus.PROCESSING,
    )
    db.add(presentation)
    await db.commit()
    await db.refresh(presentation)

    # relative_path is relative to UPLOAD_DIR.parent (e.g. "uploads/presentation_sources/x.pptx")
    background_tasks.add_task(process_presentation, presentation.id, relative_path)

    return PresentationResponse.from_model(presentation, slide_urls=[])


@router.post("/presentations/generate", response_model=PresentationResponse)
async def generate_presentation(
    background_tasks: BackgroundTasks,
    subject: str = Form(...),
    grade: str = Form(...),
    topic: str = Form(...),
    slides_count: int = Form(12),
    outline: str | None = Form(None),
    model: str = Form("gemini-2.5-flash"),
    template_id: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate a presentation via AI, persist it, and convert it into slide images.

    template_id: a template id, "none" for the plain design, or empty / "auto"
    to let the server pick a design from the subject and topic. The slide list
    is kept as an editable draft (presentation_editor.py)."""
    from src.services.ai_service import ai_service
    from src.services.presentation_draft_service import (
        build_pptx, parse_template_choice, pick_template, save_draft, write_source,
    )
    from src.services.presentation_service import build_presentation_data

    auto, chosen = parse_template_choice(template_id)
    if chosen:
        from src.services.presentation_template_service import TemplateError, active_template_path
        try:
            await active_template_path(db, chosen)
        except TemplateError as e:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    elif auto:
        chosen = await pick_template(db, subject, topic, seed=f"{current_user.id}|{topic}")

    try:
        presentation_data = await build_presentation_data(
            subject, grade, topic, slides_count, outline, model, ai_service
        )
        pptx_output = await build_pptx(db, chosen, presentation_data)
    except Exception as e:
        logger.error(f"Error generating presentation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate presentation: {str(e)}",
        )

    relative_source = write_source(pptx_output)

    presentation = Presentation(
        owner_id=current_user.id,
        title=topic,
        source=PresentationSource.AI,
        status=PresentationStatus.PROCESSING,
    )
    db.add(presentation)
    await db.flush()
    await save_draft(db, presentation.id, chosen, presentation_data, relative_source, subject=subject, grade=grade)
    await db.commit()
    await db.refresh(presentation)

    background_tasks.add_task(process_presentation, presentation.id, relative_source)

    return PresentationResponse.from_model(presentation, slide_urls=[])


@router.get("/presentations/{presentation_id}", response_model=PresentationResponse)
async def get_presentation(
    presentation_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    presentation = await db.get(Presentation, presentation_id)
    if not presentation or presentation.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return PresentationResponse.from_model(presentation, slide_urls=_slide_urls(presentation))


@router.get("/presentations", response_model=list[PresentationResponse])
async def list_presentations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        await db.scalars(
            select(Presentation)
            .where(Presentation.owner_id == current_user.id)
            .order_by(Presentation.created_at.desc())
        )
    ).all()
    return [PresentationResponse.from_model(p, slide_urls=_slide_urls(p)) for p in rows]
