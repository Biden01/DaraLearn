"""
Converts an uploaded or AI-generated presentation (PPTX or PDF) into a
sequence of slide PNG images that a classroom display can render directly,
with no client-side PDF/PPTX rendering required.

Pipeline: PPTX -> PDF (LibreOffice headless) -> PNG per page (poppler's
pdftoppm). PDF sources skip the first step.
"""
import asyncio
import logging
import os
import shutil
import subprocess
import uuid
from pathlib import Path

from src.db.session import async_session_maker
from src.models.presentation import Presentation, PresentationStatus

logger = logging.getLogger(__name__)

MEDIA_PRESENTATIONS_DIR = Path("media/presentations")
SOFFICE_TIMEOUT = 120
PDFTOPPM_TIMEOUT = 60


class SlideConversionError(Exception):
    pass


def _run(cmd: list[str], timeout: int, extra_env: dict[str, str] | None = None) -> None:
    env = {**os.environ, **extra_env} if extra_env else None
    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=True, env=env)
    except subprocess.CalledProcessError as e:
        stderr_tail = (e.stderr or "")[-500:]
        raise SlideConversionError(f"{cmd[0]} failed (exit {e.returncode}): {stderr_tail}")
    except subprocess.TimeoutExpired:
        # soffice forks into a detached soffice.bin that isn't reaped when
        # the launcher process is killed on timeout. Match on the full
        # command line (it contains this job's unique work_dir path) rather
        # than bare "soffice", so a timeout in one job can't kill a
        # different job's still-running conversion.
        subprocess.run(["pkill", "-9", "-f", " ".join(cmd)], capture_output=True)
        raise SlideConversionError(f"{cmd[0]} timed out after {timeout}s")
    except FileNotFoundError:
        raise SlideConversionError(f"{cmd[0]} is not installed in this image")


def _pptx_to_pdf(pptx_path: Path, work_dir: Path) -> Path:
    # Each conversion job gets its own LibreOffice profile dir - running
    # soffice concurrently without -env:UserInstallation collides/serializes
    # on a shared lock file inside the container.
    profile_dir = work_dir / "lo_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    _run(
        [
            "soffice", "--headless", "--norestore",
            f"-env:UserInstallation=file://{profile_dir}",
            "--convert-to", "pdf", "--outdir", str(work_dir), str(pptx_path),
        ],
        timeout=SOFFICE_TIMEOUT,
        # Without forcing the "svp" (headless-safe) VCL backend, soffice can
        # hang indefinitely in a minimal container trying to probe a display
        # that doesn't exist - confirmed by hand: it hangs past any
        # reasonable timeout without this, and returns immediately with it.
        extra_env={"SAL_USE_VCLPLUGIN": "svp"},
    )
    pdf_path = work_dir / f"{pptx_path.stem}.pdf"
    if not pdf_path.exists():
        raise SlideConversionError("LibreOffice did not produce a PDF")
    return pdf_path


def _pdf_to_pngs(pdf_path: Path, work_dir: Path) -> list[Path]:
    prefix = work_dir / "page"
    _run(["pdftoppm", "-png", "-r", "120", str(pdf_path), str(prefix)], timeout=PDFTOPPM_TIMEOUT)
    # pdftoppm doesn't zero-pad page numbers consistently ("page-1.png" vs
    # "page-01.png" depending on page count) - sort numerically, not
    # lexically, before renumbering into our own slide_NNN scheme.
    pages = sorted(work_dir.glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
    if not pages:
        raise SlideConversionError("pdftoppm produced no PNG pages")
    return pages


def _convert_sync(presentation_id: int, source_path: Path) -> list[str]:
    """Blocking pipeline: source(pdf|pptx) -> PDF -> numbered PNGs in
    media/presentations/{id}/. Returns paths relative to media/."""
    # Must be absolute: _pptx_to_pdf builds a file:// URI from work_dir, and
    # a relative path there makes the first path segment look like a URI
    # host instead of part of the path - soffice then hangs indefinitely
    # instead of erroring, which is a much nastier failure than a simple
    # bad-path error would be. Confirmed by hand on this exact container.
    out_dir = (MEDIA_PRESENTATIONS_DIR / str(presentation_id)).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    work_dir = out_dir / f"_work_{uuid.uuid4().hex}"
    work_dir.mkdir(parents=True, exist_ok=True)
    try:
        pdf_path = source_path if source_path.suffix.lower() == ".pdf" else _pptx_to_pdf(source_path, work_dir)
        pages = _pdf_to_pngs(pdf_path, work_dir)

        relative_paths = []
        for idx, page in enumerate(pages, start=1):
            final_name = f"slide_{idx:03d}.png"
            final_path = out_dir / final_name
            shutil.move(str(page), str(final_path))
            relative_paths.append(f"presentations/{presentation_id}/{final_name}")
        return relative_paths
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


async def process_presentation(presentation_id: int, source_path: str) -> None:
    """Background task entry point (added via BackgroundTasks.add_task).

    Opens its own short-lived DB session - the request's session is long
    gone by the time this background task actually runs.
    """
    async with async_session_maker() as db:
        presentation = await db.get(Presentation, presentation_id)
        if presentation is None:
            return
        try:
            relative_paths = await asyncio.to_thread(_convert_sync, presentation_id, Path(source_path))
            presentation.slide_image_paths = relative_paths
            presentation.slide_count = len(relative_paths)
            presentation.status = PresentationStatus.READY
            presentation.error_message = None
        except Exception as e:
            logger.exception("Slide conversion failed for presentation %s", presentation_id)
            presentation.status = PresentationStatus.FAILED
            presentation.error_message = str(e)[:2000]
        await db.commit()
