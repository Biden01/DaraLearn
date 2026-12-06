"""БЖБ/ТЖБ онлайн: учитель выдаёт ссылку на БЖБ/ТЖБ из ИИ-материала, ученик пишет ответы с телефона,
учитель отмечает выполненные дескрипторы — баллы считаются сами; ученик по той же ссылке видит свой балл.

Ученику не показываем ответы и дескрипторы (только задание и сколько баллов оно стоит).
Вошедший ученик класса (ссылка с классом) отвечает под своим аккаунтом — работа видна в его карточке.
"""
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import COOKIE
from app.modules.library.ai_tools import _mine
from app.modules.library.deps import teacher
from app.modules.library.models import SorAnswer, SorLink, TeachingMaterial
from app.modules.library.tests_api import _class_student
from app.modules.school.access import get_class
from app.modules.school.models import User

router = APIRouter(prefix="/library/sor", tags=["library"])
KINDS = ("SOR", "SOCH")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _tasks(m: TeachingMaterial) -> list[dict]:
    return [t for t in (m.content or {}).get("tasks") or [] if isinstance(t, dict)]


def _max(t: dict) -> int:
    return sum(int(d.get("points") or 0) for d in t.get("descriptors") or [] if isinstance(d, dict))


def _sor(db: Session, user: User, mid: int) -> TeachingMaterial:
    m = _mine(db, user, mid)
    if m.material_type not in KINDS or not _tasks(m):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "not_sor")
    return m


# ---------- учитель

class LinkIn(BaseModel):
    class_id: int | None = None
    group_name: str | None = Field(None, max_length=200)
    days: int = Field(7, ge=1, le=90)


def _link_out(db: Session, k: SorLink) -> dict:
    n = db.scalar(select(func.count()).select_from(SorAnswer).where(SorAnswer.link_id == k.id)) or 0
    return {"id": k.id, "code": k.code, "group_name": k.group_name, "class_id": k.class_id, "answers": n,
            "active": k.is_active and (not k.expires_at or k.expires_at > _now()),
            "expires_at": k.expires_at.isoformat() if k.expires_at else None}


@router.post("/{mid}/links", status_code=status.HTTP_201_CREATED)
def make_link(mid: int, body: LinkIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    m = _sor(db, user, mid)
    group = body.group_name
    if body.class_id:
        group = group or get_class(db, user, body.class_id).name
    k = SorLink(material_id=m.id, owner_id=user.id, class_id=body.class_id, code=secrets.token_urlsafe(8),
                group_name=(group or "").strip() or None, expires_at=_now() + timedelta(days=body.days))
    db.add(k)
    db.commit()
    return _link_out(db, k)


@router.post("/links/{link_id}/close")
def close_link(link_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    k = db.get(SorLink, link_id)
    if not k or k.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    k.is_active = False
    db.commit()
    return _link_out(db, k)


def _answer_out(a: SorAnswer, with_answers: bool = False) -> dict:
    out = {"id": a.id, "name": a.student_name, "student_id": a.student_id, "points": a.points, "max": a.max_points,
           "graded": a.graded_at is not None, "submitted_at": a.submitted_at.isoformat(), "seconds": a.seconds}
    if with_answers:
        out.update(answers=a.answers, marks=a.marks or {}, comment=a.comment)
    return out


@router.get("/{mid}")
def overview(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Ссылки и работы учеников по этому БЖБ/ТЖБ."""
    m = _sor(db, user, mid)
    links = db.scalars(select(SorLink).where(SorLink.material_id == m.id).order_by(SorLink.id.desc())).all()
    answers = db.scalars(select(SorAnswer).where(SorAnswer.link_id.in_([k.id for k in links]))
                         .order_by(SorAnswer.submitted_at.desc())).all() if links else []
    group = {k.id: k.group_name for k in links}
    return {"links": [_link_out(db, k) for k in links],
            "answers": [{**_answer_out(a), "group": group.get(a.link_id)} for a in answers]}


def _own_answer(db: Session, user: User, aid: int) -> tuple[SorAnswer, TeachingMaterial]:
    a = db.get(SorAnswer, aid)
    k = db.get(SorLink, a.link_id) if a else None
    if not k or k.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return a, db.get(TeachingMaterial, k.material_id)


@router.get("/answers/{aid}")
def answer(aid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    a, _ = _own_answer(db, user, aid)
    return _answer_out(a, with_answers=True)


class GradeIn(BaseModel):
    marks: dict[str, list[int]] = Field(default_factory=dict)  # номер задания → индексы выполненных дескрипторов
    comment: str | None = Field(None, max_length=2000)


@router.put("/answers/{aid}")
def grade(aid: int, body: GradeIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    a, m = _own_answer(db, user, aid)
    total, marks = 0, {}
    for t in _tasks(m):
        n = str(t.get("n"))
        ds = [d for d in t.get("descriptors") or [] if isinstance(d, dict)]
        idx = sorted({i for i in body.marks.get(n, []) if 0 <= i < len(ds)})
        marks[n] = idx
        total += sum(int(ds[i].get("points") or 0) for i in idx)
    a.marks, a.points, a.comment, a.graded_at = marks, total, (body.comment or "").strip() or None, _now()
    db.commit()
    return _answer_out(a, with_answers=True)


# ---------- ученик (без входа)

def _open(db: Session, code: str) -> tuple[SorLink, TeachingMaterial]:
    k = db.scalar(select(SorLink).where(SorLink.code == code))
    if not k:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    m = db.get(TeachingMaterial, k.material_id)
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return k, m


def _student_view(m: TeachingMaterial) -> dict:
    c = m.content or {}
    return {"title": c.get("title") or m.title, "time": c.get("time"), "lang": c.get("_lang"),
            "kind": m.material_type.lower(), "subject": m.subject, "grade": m.grade,
            "tasks": [{"n": t.get("n"), "task": t.get("task"), "points": _max(t)} for t in _tasks(m)]}


@router.get("/go/{code}")
def open_by_link(code: str, db: Session = Depends(get_db), session: str = Cookie("", alias=COOKIE)) -> dict:
    k, m = _open(db, code)
    active = k.is_active and (not k.expires_at or k.expires_at > _now())
    me = _class_student(db, k, session)
    return {**_student_view(m), "active": active, "group_name": k.group_name, "me": {"name": me.name} if me else None}


class SubmitIn(BaseModel):
    name: str = Field("", max_length=200)
    answers: dict[str, str] = Field(default_factory=dict)  # номер задания → ответ
    seconds: int | None = Field(None, ge=0, le=6 * 3600)


@router.post("/go/{code}", status_code=status.HTTP_201_CREATED)
def submit(code: str, body: SubmitIn, db: Session = Depends(get_db), session: str = Cookie("", alias=COOKIE)) -> dict:
    k, m = _open(db, code)
    if not k.is_active or (k.expires_at and k.expires_at <= _now()):
        raise HTTPException(status.HTTP_410_GONE, "link_closed")
    me = _class_student(db, k, session)
    name = me.name if me else body.name.strip()
    if len(name) < 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "name")
    tasks = _tasks(m)
    nums = {str(t.get("n")) for t in tasks}
    answers = {n: v.strip()[:4000] for n, v in body.answers.items() if n in nums}
    if me:  # повторная отправка вошедшего ученика заменяет прежнюю непроверенную работу
        old = db.scalar(select(SorAnswer).where(SorAnswer.link_id == k.id, SorAnswer.student_id == me.id))
        if old and old.graded_at is None:
            old.answers, old.submitted_at, old.seconds = answers, _now(), body.seconds
            db.commit()
            return {"token": old.token}
        if old:
            raise HTTPException(status.HTTP_409_CONFLICT, "already_graded")
    a = SorAnswer(link_id=k.id, student_id=me.id if me else None, student_name=name[:200], token=secrets.token_urlsafe(16),
                  answers=answers, max_points=sum(_max(t) for t in tasks), seconds=body.seconds)
    db.add(a)
    db.commit()
    return {"token": a.token}


@router.get("/go/{code}/result/{token}")
def my_result(code: str, token: str, db: Session = Depends(get_db)) -> dict:
    """Ученик по своему токену: отправлено ли, проверено ли, баллы и какие дескрипторы выполнены."""
    k, m = _open(db, code)
    a = db.scalar(select(SorAnswer).where(SorAnswer.token == token, SorAnswer.link_id == k.id))
    if not a:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    out = {"name": a.student_name, "graded": a.graded_at is not None, "points": a.points, "max": a.max_points,
           "comment": a.comment, "answers": a.answers}
    if a.graded_at:  # после проверки — дескрипторы с отметками (как на бумажном БЖБ)
        out["tasks"] = [{"n": t.get("n"), "descriptors": [
            {"text": d.get("text"), "points": d.get("points"), "ok": i in (a.marks or {}).get(str(t.get("n")), [])}
            for i, d in enumerate(t.get("descriptors") or []) if isinstance(d, dict)]} for t in _tasks(m)]
    return out
