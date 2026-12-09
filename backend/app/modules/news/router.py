"""Жаңалықтар — новости и новые функции платформы (первый пункт меню у всех ролей).

  GET    /news            — опубликованные новости для моей роли (закреплённые сверху) и сколько непрочитанных
  GET    /news/unread     — {count} для бейджа в меню
  POST   /news/seen       — открыл раздел: всё прочитано
Админ:
  GET    /news/admin      — все, включая черновики
  POST   /news            — создать
  PATCH  /news/{id}       — изменить (опубликовать / снять, закрепить)
  POST   /news/image      — загрузить картинку баннера → {path, url}; новости с картинкой крутятся каруселью сверху
  DELETE /news/{id}
"""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import current_user, require_role, session_impersonator
from app.modules.library.deps import file_url, remove_file, save_upload
from app.modules.news.models import News, NewsSeen
from app.modules.school.models import User

router = APIRouter(prefix="/news", tags=["news"])

Role = Literal["student", "teacher", "curator", "admin", "parent"]
Kind = Literal["news", "feature", "update"]
admin = require_role("admin")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _out(n: News) -> dict:
    return {"id": n.id, "title": n.title, "body": n.body, "kind": n.kind, "audience": n.audience or [],
            "image": n.image, "image_url": file_url(n.image),
            "pinned": n.pinned, "published": n.published,
            "published_at": n.published_at.isoformat() if n.published_at else None,
            "created_at": n.created_at.isoformat() if n.created_at else None,
            "updated_at": n.updated_at.isoformat() if n.updated_at else None}


def _for(user: User, items: list[News]) -> list[News]:
    """Админ видит всё, остальные — новости для своей роли и «для всех»."""
    return [n for n in items if user.role == "admin" or not n.audience or user.role in n.audience]


def _seen(db: Session, user: User) -> datetime | None:
    s = db.get(NewsSeen, user.id)
    return s.seen_at if s else None


def _list(db: Session, user: User) -> list[News]:
    rows = db.scalars(select(News).where(News.published.is_(True))
                      .order_by(News.pinned.desc(), News.published_at.desc(), News.id.desc()).limit(200)).all()
    return _for(user, list(rows))


def _is_new(n: News, seen: datetime | None) -> bool:
    return seen is None or (n.published_at is not None and n.published_at > seen)


def _unread(items: list[News], seen: datetime | None) -> int:
    return sum(1 for n in items if _is_new(n, seen))


@router.get("")
def feed(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    items = _list(db, user)
    seen = _seen(db, user)
    return {"items": [{**_out(n), "new": _is_new(n, seen)} for n in items], "unread": _unread(items, seen)}


@router.get("/unread")
def unread(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"count": _unread(_list(db, user), _seen(db, user))}


@router.post("/seen")
def seen(user: User = Depends(current_user), imp: int | None = Depends(session_impersonator),
         db: Session = Depends(get_db)) -> dict:
    if imp:  # «Смотреть как» не отмечает прочитанным за человека
        return {"ok": True}
    s = db.get(NewsSeen, user.id)
    now = _now()
    if s:
        s.seen_at = now
    else:
        db.add(NewsSeen(user_id=user.id, seen_at=now))
    db.commit()
    return {"ok": True}


# ---------- админ

def _check_image(v: str | None) -> str | None:
    """Картинка — только своя загрузка через /news/image."""
    if not v:
        return None
    if not v.startswith("uploads/images/") or ".." in v or len(v) > 300:
        raise ValueError("bad_image")
    return v


class NewsIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(default="", max_length=20000)
    kind: Kind = "news"
    audience: list[Role] = []
    image: str | None = None
    pinned: bool = False
    published: bool = True

    @field_validator("title")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("empty")
        return v

    @field_validator("image")
    @classmethod
    def _image(cls, v: str | None) -> str | None:
        return _check_image(v)


class NewsPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    body: str | None = Field(None, max_length=20000)
    kind: Kind | None = None
    audience: list[Role] | None = None
    image: str | None = None
    pinned: bool | None = None
    published: bool | None = None

    @field_validator("image")
    @classmethod
    def _image(cls, v: str | None) -> str | None:
        return _check_image(v)


def _get(db: Session, nid: int) -> News:
    n = db.get(News, nid)
    if not n:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return n


@router.get("/admin")
def admin_list(me: User = Depends(admin), db: Session = Depends(get_db)) -> dict:
    rows = db.scalars(select(News).order_by(News.published.asc(), News.pinned.desc(), News.created_at.desc(), News.id.desc())).all()
    return {"items": [_out(n) for n in rows]}


@router.post("", status_code=201)
def create(body: NewsIn, me: User = Depends(admin), db: Session = Depends(get_db)) -> dict:
    n = News(**{**body.model_dump(), "audience": sorted(set(body.audience))}, author_id=me.id,
             published_at=_now() if body.published else None)
    db.add(n)
    db.commit()
    db.refresh(n)
    return _out(n)


@router.patch("/{nid}")
def patch(nid: int, body: NewsPatch, me: User = Depends(admin), db: Session = Depends(get_db)) -> dict:
    n = _get(db, nid)
    data = body.model_dump(exclude_unset=True)
    if "title" in data:
        if not (data["title"] or "").strip():
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "empty")
        data["title"] = data["title"].strip()
    if "audience" in data:
        data["audience"] = sorted(set(data["audience"] or []))
    old_image = n.image
    if "image" in data:
        n.image = data.pop("image")
    for k, v in data.items():
        if v is not None:
            setattr(n, k, v)
    if n.published and not n.published_at:  # опубликовали черновик — у всех загорится как новая
        n.published_at = _now()
    db.commit()
    if old_image and old_image != n.image:
        remove_file(old_image)
    db.refresh(n)
    return _out(n)


@router.delete("/{nid}", status_code=204)
def delete(nid: int, me: User = Depends(admin), db: Session = Depends(get_db)) -> Response:
    n = _get(db, nid)
    image = n.image
    db.delete(n)
    db.commit()
    remove_file(image)
    return Response(status_code=204)


@router.post("/image", status_code=201)
def image(file: UploadFile = File(...), me: User = Depends(admin)) -> dict:
    rel, _, _ = save_upload(file, "images")
    return {"path": rel, "url": file_url(rel)}
