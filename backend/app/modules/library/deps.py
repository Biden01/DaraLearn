"""Общее для API библиотеки: кто учитель, кто модератор, где лежат файлы."""
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings
from app.core.security import require_role

# Библиотекой пользуются учителя, кураторы и админы (админ проходит require_role всегда).
teacher = require_role("teacher", "curator")


def is_moderator(user) -> bool:
    """Модератор библиотеки: админ платформы или флаг library_admin (выдаёт админ)."""
    return user.role == "admin" or bool(getattr(user, "library_admin", False))


def can_edit(user, author_id: int | None) -> bool:
    return is_moderator(user) or (author_id is not None and author_id == user.id)


def ensure_edit(user, author_id: int | None) -> None:
    if not can_edit(user, author_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")


def file_url(path: str | None) -> str | None:
    """Путь из базы → адрес для браузера. «uploads/…» и «media/…» отдаются как есть; пути прежнего сервиса
    без префикса («files/qmj/…», «question_photos/…») лежат в media/."""
    if not path or path.strip() in ("None", "null"):  # прежний сервис местами писал строку «None»
        return None
    if path.startswith(("http://", "https://", "/")):
        return path
    if path.startswith(("uploads/", "media/")):
        return "/" + path
    return "/media/" + path


def data_dir() -> Path:
    return Path(settings.library_data_dir)


DOC_EXT = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".rtf"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
VIDEO_EXT = {".mp4", ".webm", ".mov"}
LIMITS = {"documents": (DOC_EXT, 20), "images": (IMAGE_EXT, 10), "videos": (VIDEO_EXT, 100),
          "presentation_sources": ({".pdf", ".pptx"}, 50)}


def save_upload(file: UploadFile, kind: str) -> tuple[str, int, str]:
    """Сохранить загрузку в uploads/<kind>/ под случайным именем → (путь для базы, размер, расширение)."""
    allowed, max_mb = LIMITS[kind]
    ext = Path(file.filename or "").suffix.lower()
    if ext not in allowed:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "file_type")
    data = file.file.read(max_mb * 1024 * 1024 + 1)
    if len(data) > max_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "file_empty")
    rel = f"uploads/{kind}/{uuid.uuid4()}{ext}"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return rel, len(data), ext.lstrip(".").upper()


def remove_file(rel: str | None) -> None:
    """Удалить свою загрузку (только из uploads/, материалы в media/ не трогаем)."""
    if rel and rel.startswith("uploads/") and ".." not in rel:
        (data_dir() / rel).unlink(missing_ok=True)
