"""«Как пользоваться DaraUstaz» — видеоуроки (пункт меню под «Жаңалықтар»).

  GET    /tutorials          — опубликованные уроки по порядку (учитель, куратор, админ; админу — и скрытые)
Админ:
  POST   /tutorials          — добавить: заголовок, описание, ссылка на видео (YouTube, Vimeo или .mp4)
                               и необязательная вертикальная версия 9:16 для телефона (video_url_mobile)
  PATCH  /tutorials/{id}     — изменить, скрыть/показать, сдвинуть (position); video_url_mobile = "" убирает вертикальную версию
  DELETE /tutorials/{id}
  POST   /tutorials/video    — загрузить видеофайл (mp4/webm/mov) → {path, url}; path можно передать вместо ссылки
                               в video_url или video_url_mobile. Заменённые и удалённые файлы стираются с диска.
"""
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import require_role
from app.modules.library.deps import file_url, remove_file, save_upload
from app.modules.news.models import Tutorial
from app.modules.school.models import User

router = APIRouter(prefix="/tutorials", tags=["news"])
viewer = require_role("teacher", "curator")  # админ проходит всегда
admin = require_role("admin")


VIDEO_DIR = "uploads/videos/"


def _url(v: str) -> str:
    """Ссылка на видео (http/https) или своя загрузка через /tutorials/video (uploads/videos/…, можно с «/» впереди)."""
    v = v.strip()
    if v.startswith("/" + VIDEO_DIR):
        v = v[1:]
    if v.startswith(VIDEO_DIR):
        if ".." in v or len(v) > 300:
            raise ValueError("bad_url")
        return v
    if not v.startswith(("https://", "http://")):
        raise ValueError("bad_url")
    return v


def _mobile(v: str | None) -> str | None:
    """Пустая ссылка — вертикальной версии нет."""
    if v is None or not v.strip():
        return None
    return _url(v)


def _out(x: Tutorial) -> dict:
    return {"id": x.id, "title": x.title, "description": x.description, "video_url": file_url(x.video_url),
            "video_url_mobile": file_url(x.video_url_mobile), "position": x.position, "published": x.published}


class TutorialIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=3000)
    video_url: str = Field(min_length=8, max_length=500)
    video_url_mobile: str | None = Field(None, max_length=500)
    published: bool = True

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("empty")
        return v.strip()

    @field_validator("video_url")
    @classmethod
    def _video(cls, v: str) -> str:
        return _url(v)

    @field_validator("video_url_mobile")
    @classmethod
    def _video_mobile(cls, v: str | None) -> str | None:
        return _mobile(v)


class TutorialPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, max_length=3000)
    video_url: str | None = Field(None, min_length=8, max_length=500)
    video_url_mobile: str | None = Field(None, max_length=500)
    position: int | None = None
    published: bool | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, v: str | None) -> str | None:
        if v is not None and not v.strip():
            raise ValueError("empty")
        return v.strip() if v else v

    @field_validator("video_url")
    @classmethod
    def _video(cls, v: str | None) -> str | None:
        return _url(v) if v is not None else v

    @field_validator("video_url_mobile")
    @classmethod
    def _video_mobile(cls, v: str | None) -> str | None:
        return "" if v is not None and not v.strip() else _mobile(v)


def _get(db: Session, tid: int) -> Tutorial:
    x = db.get(Tutorial, tid)
    if not x:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return x


@router.get("")
def items(user: User = Depends(viewer), db: Session = Depends(get_db)) -> dict:
    q = select(Tutorial).order_by(Tutorial.position, Tutorial.id)
    if user.role != "admin":
        q = q.where(Tutorial.published.is_(True))
    return {"items": [_out(x) for x in db.scalars(q)]}


@router.post("", status_code=201)
def create(body: TutorialIn, me: User = Depends(admin), db: Session = Depends(get_db)) -> dict:
    last = db.scalar(select(func.max(Tutorial.position))) or 0
    x = Tutorial(**body.model_dump(), position=last + 1)
    db.add(x)
    db.commit()
    return _out(x)


@router.patch("/{tid}")
def patch(tid: int, body: TutorialPatch, me: User = Depends(admin), db: Session = Depends(get_db)) -> dict:
    x = _get(db, tid)
    old = {x.video_url, x.video_url_mobile}
    for k, v in body.model_dump(exclude_unset=True).items():
        if k == "video_url_mobile":
            x.video_url_mobile = v or None  # "" — убрать вертикальную версию
        elif v is not None:
            setattr(x, k, v)
    db.commit()
    for f in old - {x.video_url, x.video_url_mobile}:
        remove_file(f)  # свою загрузку, которую заменили, стираем; внешние ссылки remove_file не трогает
    return _out(x)


@router.delete("/{tid}", status_code=204)
def delete(tid: int, me: User = Depends(admin), db: Session = Depends(get_db)) -> Response:
    x = _get(db, tid)
    files = (x.video_url, x.video_url_mobile)
    db.delete(x)
    db.commit()
    for f in files:
        remove_file(f)
    return Response(status_code=204)


@router.post("/video", status_code=201)
def video(file: UploadFile = File(...), me: User = Depends(admin)) -> dict:
    rel, _, _ = save_upload(file, "videos")
    return {"path": rel, "url": file_url(rel)}
