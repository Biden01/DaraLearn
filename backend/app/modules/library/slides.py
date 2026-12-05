"""Презентация (PPTX/PDF) → картинки слайдов для показа на уроке.

PPTX → PDF (LibreOffice без экрана) → PNG на страницу (pdftoppm из poppler). PDF пропускает первый шаг.
Картинки — в <library_data>/media/presentations/{id}/slide_NNN.png, в базе путь относительно media/.
Запускается фоновой задачей FastAPI (синхронная функция — в пуле потоков).
"""
import logging
import os
import shutil
import subprocess
import uuid
from pathlib import Path

from app.core.db import SessionLocal
from app.modules.library.deps import data_dir
from app.modules.library.models import Presentation

log = logging.getLogger(__name__)

SOFFICE_TIMEOUT = 120
PDFTOPPM_TIMEOUT = 60

# Прежний сервис хранил enum'ы по имени — пишем так же, пока он работает с теми же таблицами.
PROCESSING, READY, FAILED = "PROCESSING", "READY", "FAILED"
UPLOAD, AI = "UPLOAD", "AI"


class SlideConversionError(Exception):
    pass


def _run(cmd: list[str], timeout: int, extra_env: dict[str, str] | None = None) -> None:
    env = {**os.environ, **extra_env} if extra_env else None
    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=True, env=env)
    except subprocess.CalledProcessError as e:
        raise SlideConversionError(f"{cmd[0]} failed (exit {e.returncode}): {(e.stderr or '')[-500:]}")
    except subprocess.TimeoutExpired:
        # soffice оставляет отцепившийся soffice.bin: добиваем по полной командной строке этого задания
        subprocess.run(["pkill", "-9", "-f", " ".join(cmd)], capture_output=True)
        raise SlideConversionError(f"{cmd[0]} timed out after {timeout}s")
    except FileNotFoundError:
        raise SlideConversionError(f"{cmd[0]} is not installed in this image")


def _pptx_to_pdf(pptx: Path, work: Path) -> Path:
    profile = work / "lo_profile"  # свой профиль LibreOffice на задание — иначе параллельные запуски мешают друг другу
    profile.mkdir(parents=True, exist_ok=True)
    _run(["soffice", "--headless", "--norestore", f"-env:UserInstallation=file://{profile}",
          "--convert-to", "pdf", "--outdir", str(work), str(pptx)],
         timeout=SOFFICE_TIMEOUT, extra_env={"SAL_USE_VCLPLUGIN": "svp"})  # без svp soffice виснет без дисплея
    pdf = work / f"{pptx.stem}.pdf"
    if not pdf.exists():
        raise SlideConversionError("LibreOffice did not produce a PDF")
    return pdf


def _pdf_to_pngs(pdf: Path, work: Path) -> list[Path]:
    _run(["pdftoppm", "-png", "-r", "120", str(pdf), str(work / "page")], timeout=PDFTOPPM_TIMEOUT)
    pages = sorted(work.glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
    if not pages:
        raise SlideConversionError("pdftoppm produced no PNG pages")
    return pages


def convert_sync(presentation_id: int, source: Path) -> list[str]:
    """source (pdf|pptx) → PNG в media/presentations/{id}/; возвращает пути относительно media/."""
    out = (data_dir() / "media" / "presentations" / str(presentation_id)).resolve()  # абсолютный: file:// для soffice
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("slide_*.png"):
        old.unlink()
    work = out / f"_work_{uuid.uuid4().hex}"
    work.mkdir(parents=True)
    try:
        pdf = source if source.suffix.lower() == ".pdf" else _pptx_to_pdf(source, work)
        paths = []
        for i, page in enumerate(_pdf_to_pngs(pdf, work), start=1):
            name = f"slide_{i:03d}.png"
            shutil.move(str(page), str(out / name))
            paths.append(f"presentations/{presentation_id}/{name}")
        return paths
    finally:
        shutil.rmtree(work, ignore_errors=True)


def process(presentation_id: int, source_rel: str) -> None:
    """Фоновая задача: своя сессия базы (сессия запроса к этому моменту закрыта)."""
    with SessionLocal() as db:
        p = db.get(Presentation, presentation_id)
        if p is None:
            return
        try:
            paths = convert_sync(presentation_id, (data_dir() / source_rel).resolve())
            p.slide_image_paths, p.slide_count, p.status, p.error_message = paths, len(paths), READY, None
        except Exception as e:
            log.exception("slide conversion failed for presentation %s", presentation_id)
            p.status, p.error_message = FAILED, str(e)[:2000]
        db.commit()
