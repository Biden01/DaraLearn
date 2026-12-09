"""Authenticated assets. Never serve originals, arbitrary filesystem paths or answer keys."""
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import Text, cast, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import current_user
from app.modules.content.learning import ensure_help_allowed
from app.modules.content.models import ContentAsset, LessonResource, Task, TaskVersion
from app.modules.content.schema import asset_ids
from app.modules.school.models import User

router = APIRouter()


def asset_path(asset: ContentAsset) -> Path:
    root = Path(settings.content_storage_dir).resolve()
    path = (root / asset.storage_key).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise HTTPException(404, "asset_not_found")
    return path


@router.get("/assets/{asset_id}")
def get_asset(asset_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    asset = db.get(ContentAsset, asset_id)
    if not asset or not asset.published or asset.visibility not in ("lesson", "question"):
        raise HTTPException(404, "asset_not_found")
    if asset.mime not in ("image/png", "image/jpeg", "image/webp"):
        raise HTTPException(404, "asset_not_found")
    # An unpublished or orphaned image does not become public just because its hash is known.
    resources = [r for r in db.scalars(select(LessonResource).where(LessonResource.published,
                 cast(LessonResource.blocks, Text).contains(asset_id)))
                 if asset_id in asset_ids(r.blocks)]
    questions = db.scalars(select(TaskVersion).where(TaskVersion.published,
        cast(TaskVersion.payload, Text).contains(asset_id)))
    question_link = any(asset_id in asset_ids({"question": v.payload["question"],
                                              "options": v.payload["options"]}) for v in questions)
    if not resources and not question_link:
        raise HTTPException(404, "asset_not_found")
    if resources and not question_link:
        ensure_help_allowed(db, user.id, [r.lesson_id for r in resources])
    return FileResponse(asset_path(asset), media_type=asset.mime,
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
