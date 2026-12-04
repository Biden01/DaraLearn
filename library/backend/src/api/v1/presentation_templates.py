"""
Presentation design templates.

  admin_router  (/admin/presentation-templates, superuser): upload, list,
                edit, replace the file, re-render the preview, delete.
  router        (/present/templates, any logged-in user): the active
                templates, for the template picker in the AI generator.
"""
import asyncio
import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_superuser, get_current_user, get_db
from src.models.presentation_template import PresentationTemplate
from src.models.user import User
from src.services.presentation_template_service import (
    MAX_TEMPLATE_SIZE,
    TEMPLATE_SOURCE_DIR,
    SlideConversionError,
    TemplateError,
    delete_template_files,
    inspect_template,
    render_preview_sync,
)

logger = logging.getLogger(__name__)

admin_router = APIRouter()
router = APIRouter()

PPTX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


# --------------------------------------------------------------------------
# schemas
# --------------------------------------------------------------------------

class TemplatePublic(BaseModel):
    id: int
    name: str
    subject: str | None
    description: str | None
    preview_url: str | None


class TemplateAdmin(TemplatePublic):
    original_filename: str | None
    layout_count: int
    is_active: bool
    sort_order: int
    created_at: str


class TemplateUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=150)
    subject: str | None = Field(None, max_length=100)
    description: str | None = Field(None, max_length=2000)
    is_active: bool | None = None
    sort_order: int | None = None


def _preview_url(t: PresentationTemplate) -> str | None:
    return f"/media/{t.preview_path}" if t.preview_path else None


def _public(t: PresentationTemplate) -> TemplatePublic:
    return TemplatePublic(
        id=t.id, name=t.name, subject=t.subject, description=t.description, preview_url=_preview_url(t)
    )


def _admin(t: PresentationTemplate) -> TemplateAdmin:
    return TemplateAdmin(
        **_public(t).model_dump(),
        original_filename=t.original_filename,
        layout_count=t.layout_count,
        is_active=t.is_active,
        sort_order=t.sort_order,
        created_at=t.created_at.isoformat(),
    )


def _clean(value: str | None) -> str | None:
    value = (value or "").strip()
    return value or None


# --------------------------------------------------------------------------
# file handling
# --------------------------------------------------------------------------

async def _save_checked_pptx(upload: UploadFile) -> tuple[Path, int]:
    """Save an upload to TEMPLATE_SOURCE_DIR after checking it really is a
    .pptx with layouts. Returns (path, layout_count). Raises 400."""
    if not (upload.filename or "").lower().endswith(".pptx"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Тек .pptx файл қабылданады")
    content = await upload.read(MAX_TEMPLATE_SIZE + 1)
    if len(content) > MAX_TEMPLATE_SIZE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Файл тым үлкен (ең көбі 30 МБ)")
    if not content:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Файл бос")

    TEMPLATE_SOURCE_DIR.mkdir(parents=True, exist_ok=True)
    path = TEMPLATE_SOURCE_DIR / f"{uuid.uuid4().hex}.pptx"
    path.write_bytes(content)
    try:
        layouts = await asyncio.to_thread(inspect_template, path)
    except TemplateError as e:
        path.unlink(missing_ok=True)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    return path, layouts


async def _render_preview(template: PresentationTemplate) -> None:
    """Best effort: a template without a preview is still usable."""
    try:
        template.preview_path = await asyncio.to_thread(
            render_preview_sync, template.id, Path(template.file_path)
        )
    except (SlideConversionError, Exception):
        logger.exception("template %s: preview rendering failed", template.id)
        template.preview_path = None


async def _get_or_404(db: AsyncSession, template_id: int) -> PresentationTemplate:
    template = await db.get(PresentationTemplate, template_id)
    if template is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Шаблон табылмады")
    return template


# --------------------------------------------------------------------------
# admin
# --------------------------------------------------------------------------

@admin_router.get("", response_model=list[TemplateAdmin])
async def admin_list_templates(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    rows = await db.scalars(
        select(PresentationTemplate).order_by(PresentationTemplate.sort_order, PresentationTemplate.id)
    )
    return [_admin(t) for t in rows]


@admin_router.post("", response_model=TemplateAdmin, status_code=status.HTTP_201_CREATED)
async def admin_create_template(
    file: UploadFile = File(...),
    name: str = Form(..., min_length=1, max_length=150),
    subject: str | None = Form(None),
    description: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_superuser),
):
    path, layouts = await _save_checked_pptx(file)
    template = PresentationTemplate(
        name=name.strip(),
        subject=_clean(subject),
        description=_clean(description),
        file_path=str(path),
        original_filename=file.filename,
        layout_count=layouts,
        is_active=True,
        sort_order=0,
        created_by_id=current_user.id,
    )
    db.add(template)
    try:
        await db.flush()  # need the id for the preview folder
        await _render_preview(template)
        await db.commit()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    await db.refresh(template)
    return _admin(template)


@admin_router.patch("/{template_id}", response_model=TemplateAdmin)
async def admin_update_template(
    template_id: int,
    body: TemplateUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    template = await _get_or_404(db, template_id)
    data = body.model_dump(exclude_unset=True)
    if "name" in data:
        if not (data["name"] or "").strip():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Атауы бос болмауы керек")
        template.name = data["name"].strip()
    if "subject" in data:
        template.subject = _clean(data["subject"])
    if "description" in data:
        template.description = _clean(data["description"])
    if data.get("is_active") is not None:
        template.is_active = data["is_active"]
    if data.get("sort_order") is not None:
        template.sort_order = data["sort_order"]
    await db.commit()
    await db.refresh(template)
    return _admin(template)


@admin_router.post("/{template_id}/file", response_model=TemplateAdmin)
async def admin_replace_template_file(
    template_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    template = await _get_or_404(db, template_id)
    path, layouts = await _save_checked_pptx(file)
    old_path = template.file_path
    template.file_path = str(path)
    template.original_filename = file.filename
    template.layout_count = layouts
    await _render_preview(template)
    await db.commit()
    Path(old_path).unlink(missing_ok=True)
    await db.refresh(template)
    return _admin(template)


@admin_router.post("/{template_id}/preview", response_model=TemplateAdmin)
async def admin_rerender_preview(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    template = await _get_or_404(db, template_id)
    await _render_preview(template)
    await db.commit()
    await db.refresh(template)
    return _admin(template)


@admin_router.get("/{template_id}/file")
async def admin_download_template(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    template = await _get_or_404(db, template_id)
    path = Path(template.file_path)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Файл табылмады")
    return FileResponse(
        path, media_type=PPTX_MEDIA_TYPE, filename=template.original_filename or f"template-{template.id}.pptx"
    )


@admin_router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_template(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    template = await _get_or_404(db, template_id)
    file_path = template.file_path
    await db.delete(template)
    await db.commit()
    delete_template_files(template_id, file_path)


# --------------------------------------------------------------------------
# teachers
# --------------------------------------------------------------------------

@router.get("", response_model=list[TemplatePublic])
async def list_active_templates(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = await db.scalars(
        select(PresentationTemplate)
        .where(PresentationTemplate.is_active.is_(True))
        .order_by(PresentationTemplate.sort_order, PresentationTemplate.id)
    )
    return [_public(t) for t in rows]
