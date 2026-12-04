"""
Checks an uploaded presentation template (.pptx) and renders its preview.

A template made in PowerPoint often has no slides at all - only a slide
master and layouts. To show what it looks like, we build a one-slide sample
deck from its first layout (title + subtitle filled with example text) and
render that through the same LibreOffice -> PDF -> PNG pipeline the slide
conversion uses.
"""
import logging
import shutil
import uuid
from pathlib import Path

from pptx import Presentation as PptxPresentation
from pptx.enum.shapes import PP_PLACEHOLDER

from src.services.slide_conversion_service import (
    SlideConversionError,
    _pdf_to_pngs,
    _pptx_to_pdf,
)

logger = logging.getLogger(__name__)

TEMPLATE_SOURCE_DIR = Path("uploads/presentation_templates")
TEMPLATE_MEDIA_DIR = Path("media/presentation_templates")
MAX_TEMPLATE_SIZE = 30 * 1024 * 1024  # 30 MB

SAMPLE_TITLE = "Сабақтың тақырыбы"
SAMPLE_SUBTITLE = "Пән · 7-сынып"


class TemplateError(ValueError):
    """The file is not a usable .pptx template; message is shown to the admin."""


def inspect_template(path: Path) -> int:
    """Open the file as a presentation; returns its number of slide layouts."""
    try:
        prs = PptxPresentation(str(path))
    except Exception as e:  # python-pptx raises many kinds for broken zips/xml
        raise TemplateError(f"Файлды PowerPoint (.pptx) ретінде ашу мүмкін болмады: {e}") from e
    layouts = len(prs.slide_layouts)
    if layouts == 0:
        raise TemplateError("Файлда бірде-бір слайд макеті (layout) жоқ")
    return layouts


def _build_sample(template_path: Path, out_path: Path) -> None:
    prs = PptxPresentation(str(template_path))
    if len(prs.slides) == 0:
        slide = prs.slides.add_slide(prs.slide_layouts[0])
        for shape in slide.placeholders:
            kind = shape.placeholder_format.type
            if kind in (PP_PLACEHOLDER.TITLE, PP_PLACEHOLDER.CENTER_TITLE):
                shape.text = SAMPLE_TITLE
            elif kind == PP_PLACEHOLDER.SUBTITLE:
                shape.text = SAMPLE_SUBTITLE
    prs.save(str(out_path))


def render_preview_sync(template_id: int, template_path: Path) -> str:
    """Blocking. Returns the preview path relative to media/."""
    # Absolute, for the same reason as slide_conversion_service: soffice
    # hangs on a file:// URI built from a relative path.
    out_dir = (TEMPLATE_MEDIA_DIR / str(template_id)).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    work_dir = out_dir / f"_work_{uuid.uuid4().hex}"
    work_dir.mkdir(parents=True, exist_ok=True)
    try:
        sample = work_dir / "sample.pptx"
        _build_sample(template_path.resolve(), sample)
        pdf = _pptx_to_pdf(sample, work_dir)
        first_page = _pdf_to_pngs(pdf, work_dir)[0]
        # Unique name so a re-uploaded file never shows a cached old preview.
        name = f"preview_{uuid.uuid4().hex[:8]}.png"
        for old in out_dir.glob("preview_*.png"):
            old.unlink(missing_ok=True)
        shutil.move(str(first_page), str(out_dir / name))
        return f"presentation_templates/{template_id}/{name}"
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


async def active_template_path(db, template_id: int) -> Path:
    """File of an active template, for generation. Raises TemplateError."""
    from src.models.presentation_template import PresentationTemplate
    template = await db.get(PresentationTemplate, template_id)
    if template is None or not template.is_active:
        raise TemplateError("Шаблон табылмады")
    path = Path(template.file_path)
    if not path.is_file():
        raise TemplateError("Шаблон файлы табылмады")
    return path


def delete_template_files(template_id: int, file_path: str | None) -> None:
    shutil.rmtree(TEMPLATE_MEDIA_DIR / str(template_id), ignore_errors=True)
    if file_path:
        Path(file_path).unlink(missing_ok=True)


__all__ = [
    "MAX_TEMPLATE_SIZE",
    "TEMPLATE_SOURCE_DIR",
    "SlideConversionError",
    "TemplateError",
    "active_template_path",
    "delete_template_files",
    "inspect_template",
    "render_preview_sync",
]
