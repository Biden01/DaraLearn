"""Пікірлер учителей DaraUstaz.

Учитель (/library/feedback):
  GET  /state — можно ли сейчас показать окошко (не оставлял пікір последние 30 дней)
  POST ""     — оставить пікір: оценка 1–5 и/или текст
Админка (/library/admin/feedback, админ и модераторы библиотеки):
  GET    ""          — список с фильтрами (статус, оценка, только с текстом, поиск) и страницами
  GET    /summary    — счётчики: новые (бейдж в меню), средняя оценка, распределение по звёздам
  PATCH  /{id}       — статус (new → read → archived) и заметка админа
  POST   /read-all   — все новые → прочитанные
  DELETE /{id}
"""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.library.billing import moderator
from app.modules.library.deps import teacher
from app.modules.library.models import Feedback
from app.modules.school.models import User

router = APIRouter(prefix="/library", tags=["library"])

QUIET = timedelta(days=30)  # после пікіра окошко молчит месяц
DAILY_LIMIT = 10  # защита от спама: не больше 10 пікірлер в сутки от одного человека


def _now() -> datetime:
    return datetime.now(timezone.utc)


class FeedbackIn(BaseModel):
    rating: int | None = Field(None, ge=1, le=5)
    text: str | None = Field(None, max_length=3000)
    page: str | None = Field(None, max_length=200)
    feature: str | None = Field(None, max_length=60)
    source: Literal["popup", "menu"] = "popup"

    @model_validator(mode="after")
    def _not_empty(self):
        self.text = (self.text or "").strip() or None
        if self.rating is None and not self.text:
            raise ValueError("empty")
        return self


@router.get("/feedback/state")
def state(user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    last = db.scalar(select(func.max(Feedback.created_at)).where(Feedback.user_id == user.id))
    return {"last_at": last.isoformat() if last else None, "can_prompt": last is None or _now() - last > QUIET}


@router.post("/feedback", status_code=201)
def create(body: FeedbackIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    recent = db.scalar(select(func.count()).select_from(Feedback).where(
        Feedback.user_id == user.id, Feedback.created_at >= _now() - timedelta(days=1))) or 0
    if recent >= DAILY_LIMIT:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many")
    fb = Feedback(user_id=user.id, rating=body.rating, text=body.text, page=body.page, feature=body.feature,
                  source=body.source, status="new", created_at=_now())
    db.add(fb)
    db.commit()
    return {"id": fb.id}


# ---------- админка

def _out(fb: Feedback, u: User | None) -> dict:
    return {"id": fb.id, "rating": fb.rating, "text": fb.text, "page": fb.page, "feature": fb.feature,
            "source": fb.source, "status": fb.status, "admin_note": fb.admin_note, "created_at": fb.created_at.isoformat(),
            "user": {"id": u.id, "name": u.name, "phone": u.phone, "email": u.email, "role": u.role} if u else None}


@router.get("/admin/feedback")
def admin_list(status_: str | None = Query(None, alias="status", pattern="^(new|read|archived|active)$"),
               rating: int | None = Query(None, ge=1, le=5), text_only: bool = False, q: str | None = None,
               skip: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
               me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    conds = []
    if status_ == "active":
        conds.append(Feedback.status != "archived")
    elif status_:
        conds.append(Feedback.status == status_)
    if rating:
        conds.append(Feedback.rating == rating)
    if text_only:
        conds.append(Feedback.text.is_not(None))
    if q and q.strip():
        like = f"%{q.strip()}%"
        conds.append(or_(Feedback.text.ilike(like), User.name.ilike(like), User.phone.ilike(like), User.email.ilike(like)))
    base = select(Feedback, User).outerjoin(User, User.id == Feedback.user_id).where(*conds)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(base.order_by(Feedback.created_at.desc(), Feedback.id.desc()).offset(skip).limit(limit)).all()
    return {"items": [_out(fb, u) for fb, u in rows], "total": total, "skip": skip, "limit": limit}


@router.get("/admin/feedback/summary")
def admin_summary(me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    total, new, week, avg, rated = db.execute(select(
        func.count(Feedback.id),
        func.count(Feedback.id).filter(Feedback.status == "new"),
        func.count(Feedback.id).filter(Feedback.created_at >= _now() - timedelta(days=7)),
        func.avg(Feedback.rating),
        func.count(Feedback.rating),
    )).one()
    stars = {str(i): 0 for i in range(1, 6)}
    for r, n in db.execute(select(Feedback.rating, func.count()).where(Feedback.rating.is_not(None)).group_by(Feedback.rating)):
        stars[str(r)] = n
    return {"total": total, "new": new, "week": week, "avg": round(float(avg), 1) if avg is not None else None,
            "rated": rated, "stars": stars}


class FeedbackPatch(BaseModel):
    status: Literal["new", "read", "archived"] | None = None
    admin_note: str | None = Field(None, max_length=2000)


def _get(db: Session, fid: int) -> Feedback:
    fb = db.get(Feedback, fid)
    if not fb:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return fb


@router.patch("/admin/feedback/{fid}")
def admin_patch(fid: int, body: FeedbackPatch, me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    fb = _get(db, fid)
    data = body.model_dump(exclude_unset=True)
    if data.get("status"):
        fb.status = data["status"]
    if "admin_note" in data:
        fb.admin_note = (data["admin_note"] or "").strip() or None
    db.commit()
    return _out(fb, db.get(User, fb.user_id) if fb.user_id else None)


@router.post("/admin/feedback/read-all")
def admin_read_all(me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    n = db.execute(update(Feedback).where(Feedback.status == "new").values(status="read")).rowcount
    db.commit()
    return {"updated": n or 0}


@router.delete("/admin/feedback/{fid}", status_code=204)
def admin_delete(fid: int, me: User = Depends(moderator), db: Session = Depends(get_db)) -> Response:
    db.delete(_get(db, fid))
    db.commit()
    return Response(status_code=204)
