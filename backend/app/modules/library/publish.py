"""Материалы учителей в общем каталоге: учитель сам отправляет свой ИИ-материал → модератор одобряет или
отклоняет → одобренный становится карточкой каталога «Автор: …» (Word-файл + тот же вид, что у генератора).

Бонус автору: за каждого нового учителя, открывшего его материал, — settings.library_author_bonus кредитов
(один раз на учителя и материал, не больше library_author_bonus_month_cap в месяц). Свои открытия, открытия
админов и модераторов бонуса не дают.
"""
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.modules.library import access
from app.modules.library.billing import moderator
from app.modules.library.deps import data_dir, remove_file, teacher
from app.modules.library.models import (Card, CardPlatformSubject, CreditEntry, MaterialPublication, TeachingMaterial,
                                        card_subject, utcnow)
from app.modules.school.models import User
from app.modules.school.router import audit

router = APIRouter(prefix="/library", tags=["library"])

BONUS = "author_bonus"


def _grade(g: str | None) -> int | None:
    m = re.search(r"\d+", g or "")
    return int(m.group()) if m and 0 <= int(m.group()) <= 12 else None


def _subject_slug(db: Session, name: str | None) -> str | None:
    """Предмет в материале хранится названием («Математика») или slug'ом — ищем slug предмета платформы."""
    from app.modules.content.models import Subject
    name = (name or "").strip().lower()
    if not name:
        return None
    for s in db.scalars(select(Subject)):
        if name == s.slug.lower() or name in {str(v).strip().lower() for v in (s.title or {}).values()}:
            return s.slug
    return None


def _level(grade: int | None) -> str | None:
    if grade is None:
        return None
    return "preschool" if grade == 0 else "primary" if grade <= 4 else "basic" if grade <= 9 else "senior"


def _bonus_key(card_id: int, viewer_id: int) -> str:
    return f"author:{card_id}:{viewer_id}"


def _earned(db: Session, card_id: int | None) -> tuple[int, int]:
    """(учителей открыли, кредитов заработано) по карточке."""
    if not card_id:
        return 0, 0
    n, s = db.execute(select(func.count(), func.coalesce(func.sum(CreditEntry.delta), 0)).where(
        CreditEntry.reason == BONUS, CreditEntry.key.like(f"author:{card_id}:%"))).one()
    return n, int(s)


def info(db: Session, material_id: int) -> dict | None:
    """Статус публикации для страницы материала у учителя."""
    p = db.scalar(select(MaterialPublication).where(MaterialPublication.material_id == material_id))
    if not p:
        return None
    viewers, earned = _earned(db, p.card_id)
    return {"id": p.id, "status": p.status, "reason": p.reason, "card_id": p.card_id, "viewers": viewers,
            "earned": earned, "created_at": p.created_at.isoformat() if p.created_at else None}


# ---------- учитель

def _own_material(db: Session, user: User, mid: int) -> TeachingMaterial:
    m = db.get(TeachingMaterial, mid)
    if not m or m.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return m


@router.post("/ai/materials/{mid}/publish", status_code=status.HTTP_201_CREATED)
def submit(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Учитель сам отправляет материал в каталог (снимок текущей версии) — на модерацию."""
    from app.modules.library.ai_tools import _material_out
    m = _own_material(db, user, mid)
    p = db.scalar(select(MaterialPublication).where(MaterialPublication.material_id == m.id))
    if p and (p.status == "pending" or (p.status == "approved" and p.card_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, p.status)
    out = _material_out(m)
    if not p:
        p = MaterialPublication(material_id=m.id, author_id=user.id)
        db.add(p)
    p.kind, p.title, p.subject, p.grade, p.topic = out["kind"], m.title, m.subject, m.grade, m.topic
    p.content, p.status, p.reason, p.reviewed_by, p.reviewed_at = m.content, "pending", None, None, None
    p.created_at = datetime.now(timezone.utc)
    db.commit()
    return info(db, m.id)


@router.delete("/ai/materials/{mid}/publish", status_code=status.HTTP_204_NO_CONTENT)
def withdraw(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    """Отозвать заявку или убрать уже опубликованный материал из каталога."""
    m = _own_material(db, user, mid)
    p = db.scalar(select(MaterialPublication).where(MaterialPublication.material_id == m.id))
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    _drop_card(db, p)
    db.delete(p)
    db.commit()


def _drop_card(db: Session, p: MaterialPublication) -> None:
    card = db.get(Card, p.card_id) if p.card_id else None
    if card:
        remove_file(card.file_path)
        db.execute(delete(card_subject).where(card_subject.c.card_id == card.id))
        db.delete(card)
    p.card_id = None


# ---------- модерация

def _pub_out(p: MaterialPublication, author: User | None, full: bool = False) -> dict:
    out = {"id": p.id, "kind": p.kind, "title": p.title, "subject": p.subject, "grade": p.grade, "topic": p.topic,
           "status": p.status, "reason": p.reason, "card_id": p.card_id, "material_id": p.material_id,
           "author": {"id": p.author_id, "name": author.name if author else None},
           "created_at": p.created_at.isoformat() if p.created_at else None,
           "reviewed_at": p.reviewed_at.isoformat() if p.reviewed_at else None}
    if full:
        out["content"] = p.content
    return out


@router.get("/admin/publications")
def publications(state: str = Query("pending", pattern="^(pending|approved|rejected)$"), q: str | None = None,
                 skip: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100),
                 user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    cond = [MaterialPublication.status == state]
    if q and q.strip():
        like = f"%{q.strip()}%"
        cond.append(MaterialPublication.title.ilike(like) | MaterialPublication.topic.ilike(like) | User.name.ilike(like))
    base = select(MaterialPublication, User).join(User, User.id == MaterialPublication.author_id).where(*cond)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    order = MaterialPublication.created_at if state == "pending" else MaterialPublication.reviewed_at.desc().nulls_last()
    rows = db.execute(base.order_by(order, MaterialPublication.id).offset(skip).limit(limit)).all()
    counts = dict(db.execute(select(MaterialPublication.status, func.count()).group_by(MaterialPublication.status)).all())
    return {"total": total, "counts": counts, "items": [_pub_out(p, u) for p, u in rows]}


def _pub(db: Session, pid: int) -> MaterialPublication:
    p = db.get(MaterialPublication, pid)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return p


@router.get("/admin/publications/{pid}")
def publication(pid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    p = _pub(db, pid)
    return _pub_out(p, db.get(User, p.author_id), full=True)


def _save_docx(p: MaterialPublication) -> str:
    from app.modules.library.ai_tools import KINDS, docx
    tmp = TeachingMaterial(user_id=p.author_id, material_type=KINDS.get(p.kind, p.kind.upper()), title=p.title,
                           subject=p.subject or "", grade=p.grade or "", topic=p.topic or "", content=p.content)
    rel = f"uploads/documents/{uuid.uuid4()}.docx"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(docx(tmp).getvalue())
    return rel


class ApproveIn(BaseModel):
    subject: str | None = Field(None, max_length=50)  # slug предмета платформы (модератор уточняет)
    grade: int | None = Field(None, ge=0, le=12)


@router.post("/admin/publications/{pid}/approve")
def approve(pid: int, body: ApproveIn | None = None, user: User = Depends(moderator),
            db: Session = Depends(get_db)) -> dict:
    """Одобрить: карточка каталога с автором, предметом, классом и Word-файлом."""
    p = _pub(db, pid)
    if p.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, p.status)
    body = body or ApproveIn()
    grade = body.grade if body.grade is not None else _grade(p.grade)
    card = Card(author_id=p.author_id, name=(p.content or {}).get("title") or p.title, grade=grade, level=_level(grade),
                description=p.topic if p.topic and p.topic != p.title else None, iframe=True,
                file_path=_save_docx(p), created_at=utcnow())
    db.add(card)
    db.flush()
    slug = (body.subject or "").strip() or _subject_slug(db, p.subject)
    if slug:
        db.add(CardPlatformSubject(card_id=card.id, slug=slug))
    p.status, p.card_id, p.reason = "approved", card.id, None
    p.reviewed_by, p.reviewed_at = user.id, datetime.now(timezone.utc)
    audit(db, user, "library.publication.approve", "publication", p.id, card_id=card.id)
    db.commit()
    return _pub_out(p, db.get(User, p.author_id))


class RejectIn(BaseModel):
    reason: str | None = Field(None, max_length=1000)


@router.post("/admin/publications/{pid}/reject")
def reject(pid: int, body: RejectIn, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Отклонить заявку или снять уже опубликованный материал (с причиной для учителя)."""
    p = _pub(db, pid)
    _drop_card(db, p)
    p.status, p.reason = "rejected", (body.reason or "").strip() or None
    p.reviewed_by, p.reviewed_at = user.id, datetime.now(timezone.utc)
    audit(db, user, "library.publication.reject", "publication", p.id)
    db.commit()
    return _pub_out(p, db.get(User, p.author_id))


# ---------- карточка каталога

def card_extra(db: Session, card: Card, viewer: User | None) -> dict:
    """Автор и ИИ-содержимое для карточки из опубликованного материала; бонус автору за нового читателя."""
    p = db.scalar(select(MaterialPublication).where(MaterialPublication.card_id == card.id,
                                                    MaterialPublication.status == "approved"))
    if not p:
        return {}
    author = db.get(User, p.author_id)
    out = {"author": {"id": p.author_id, "name": author.name if author else None}, "ai_kind": p.kind}
    if viewer is None:
        return out
    out["ai"] = {"id": p.id, "kind": p.kind, "title": p.title, "subject": p.subject, "grade": p.grade,
                 "topic": p.topic, "content": p.content}
    if settings.library_author_bonus > 0 and author and viewer.id != p.author_id and not access.unlimited(viewer):
        key = _bonus_key(card.id, viewer.id)
        if db.scalar(select(CreditEntry.id).where(CreditEntry.user_id == p.author_id, CreditEntry.key == key)):
            return out  # за этого читателя бонус уже был
        month = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        got = db.scalar(select(func.coalesce(func.sum(CreditEntry.delta), 0)).where(
            CreditEntry.user_id == p.author_id, CreditEntry.reason == BONUS, CreditEntry.created_at >= month)) or 0
        if got + settings.library_author_bonus <= settings.library_author_bonus_month_cap:
            access.grant(db, p.author_id, settings.library_author_bonus, BONUS, key)
            db.commit()
    return out
