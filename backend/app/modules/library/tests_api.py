"""Тесты учителя: создание целиком (вопросы и варианты одним запросом), каталог, ссылка ученикам и результаты.

Ученик проходит тест по ссылке без аккаунта: вводит имя (и класс), ответы проверяются на сервере,
результат виден учителю. Ссылку можно выдать своему классу платформы: если ученик класса вошёл в DaraLearn,
результат записывается на него (имя не вводит) и виден на странице класса и в карточке ученика.
"""
import secrets
from datetime import timedelta

import jwt
from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import COOKIE
from app.modules.library.deps import can_edit, ensure_edit, file_url, teacher
from app.modules.library.models import LibAnswer, LibQuestion, LibTest, LibTestResult, TestLink, utcnow
from app.modules.library.subject_codes import test_codes_for
from app.modules.school.access import class_students, get_class, get_student
from app.modules.school.models import ClassMember, User

router = APIRouter(prefix="/library/tests", tags=["library"])


class AnswerIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    correct: bool = False


class QuestionIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    photo: str | None = Field(None, max_length=500)
    answers: list[AnswerIn] = Field(min_length=2, max_length=8)

    @field_validator("answers")
    @classmethod
    def one_correct(cls, v: list[AnswerIn]) -> list[AnswerIn]:
        if sum(a.correct for a in v) != 1:
            raise ValueError("exactly one correct answer")
        return v


class TestIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    subject: str = Field(min_length=1, max_length=200)  # slug предмета платформы (или старый код)
    duration: int = Field(30, ge=1, le=240)
    difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")
    questions: list[QuestionIn] = Field(min_length=1, max_length=100)


def _brief(t: LibTest, n: int, authors: dict[int, str]) -> dict:
    return {"id": t.id, "title": t.title, "subject": t.subject, "duration": t.duration, "difficulty": t.difficulty,
            "questions": n, "author": authors.get(t.user_id), "author_id": t.user_id,
            "created_at": t.created_at.isoformat() if t.created_at else None}


@router.get("")
def tests(subject: str | None = Query(None, max_length=50), q: str | None = Query(None, max_length=120),
          mine: bool = False, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
          user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    cond = []
    if subject:
        cond.append(LibTest.subject.in_(test_codes_for(db, subject)))
    if q and q.strip():
        cond.append(LibTest.title.ilike(f"%{q.strip()}%"))
    if mine:
        cond.append(LibTest.user_id == user.id)
    total = db.scalar(select(func.count()).select_from(LibTest).where(*cond))
    nq = (select(func.count()).select_from(LibQuestion).where(LibQuestion.test_id == LibTest.id)
          .correlate(LibTest).scalar_subquery())
    rows = db.execute(select(LibTest, nq).where(*cond).order_by(LibTest.id.desc()).offset(skip).limit(limit)).all()
    ids = {t.user_id for t, _ in rows if t.user_id}
    authors = dict(db.execute(select(User.id, User.name).where(User.id.in_(ids))).all()) if ids else {}
    return {"total": total, "items": [_brief(t, n, authors) for t, n in rows]}


def _get(db: Session, test_id: int) -> LibTest:
    t = db.get(LibTest, test_id)
    if not t:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return t


def _questions(t: LibTest, with_key: bool) -> list[dict]:
    out = []
    for q in t.questions:
        item = {"id": q.id, "text": q.text, "photo": file_url(q.photo),
                "answers": [{"id": a.id, "text": a.text, **({"correct": a.is_correct} if with_key else {})}
                            for a in q.answers]}
        out.append(item)
    return out


@router.get("/{test_id}")
def test(test_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Автор и модератор видят ключ; другие учителя — тест без ответов (могут пройти сами или дать ученикам)."""
    t = _get(db, test_id)
    edit = can_edit(user, t.user_id)
    return {**_brief(t, len(t.questions), {}), "can_edit": edit, "questions": _questions(t, edit)}


def _fill(t: LibTest, body: TestIn) -> None:
    t.title, t.subject, t.duration, t.difficulty = body.title.strip(), body.subject, body.duration, body.difficulty
    t.questions = [LibQuestion(text=q.text.strip(), photo=q.photo, order=i,
                               answers=[LibAnswer(text=a.text.strip(), is_correct=a.correct, order=j)
                                        for j, a in enumerate(q.answers)])
                   for i, q in enumerate(body.questions)]


@router.post("", status_code=status.HTTP_201_CREATED)
def create(body: TestIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    t = LibTest(user_id=user.id)
    _fill(t, body)
    db.add(t)
    db.commit()
    return test(t.id, user, db)


@router.put("/{test_id}")
def replace(test_id: int, body: TestIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    t = _get(db, test_id)
    ensure_edit(user, t.user_id)
    _fill(t, body)
    db.commit()
    return test(t.id, user, db)


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove(test_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    t = _get(db, test_id)
    ensure_edit(user, t.user_id)
    db.delete(t)
    db.commit()


@router.post("/{test_id}/copy", status_code=status.HTTP_201_CREATED)
def copy(test_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Скопировать чужой тест к себе, чтобы изменить."""
    src = _get(db, test_id)
    t = LibTest(user_id=user.id, title=src.title[:200], subject=src.subject, duration=src.duration,
                difficulty=src.difficulty,
                questions=[LibQuestion(text=q.text, photo=q.photo, order=q.order,
                                       answers=[LibAnswer(text=a.text, is_correct=a.is_correct, order=a.order)
                                                for a in q.answers]) for q in src.questions])
    db.add(t)
    db.commit()
    return test(t.id, user, db)


# ---------- Ссылка ученикам и результаты

class LinkIn(BaseModel):
    group_name: str | None = Field(None, max_length=200)
    days: int | None = Field(7, ge=1, le=90)
    class_id: int | None = None  # свой класс платформы: результаты — на странице класса


@router.post("/{test_id}/links", status_code=status.HTTP_201_CREATED)
def make_link(test_id: int, body: LinkIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    t = _get(db, test_id)
    c = get_class(db, user, body.class_id) if body.class_id else None
    link = TestLink(test_id=t.id, unique_hash=secrets.token_urlsafe(9),
                    group_name=(body.group_name or "").strip() or (c.name if c else None), class_id=c.id if c else None,
                    expires_at=utcnow() + timedelta(days=body.days) if body.days else None, owner_id=user.id)
    db.add(link)
    db.commit()
    return _link_out(link)


def _link_out(link: TestLink) -> dict:
    return {"id": link.id, "code": link.unique_hash, "group_name": link.group_name, "class_id": link.class_id, "active": link.is_valid,
            "expires_at": link.expires_at.isoformat() if link.expires_at else None, "attempts": link.attempts_count}


@router.get("/{test_id}/results")
def results(test_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Результаты учеников по ссылкам, которые выдал этот учитель (автор теста видит все)."""
    t = _get(db, test_id)
    cond = [TestLink.test_id == t.id]
    if not can_edit(user, t.user_id):
        cond.append(TestLink.owner_id == user.id)
    links = list(db.scalars(select(TestLink).where(*cond).order_by(TestLink.id.desc())))
    groups = {l.group_name for l in links}
    res = list(db.scalars(select(LibTestResult).where(
        LibTestResult.test_id == t.id, LibTestResult.link_id.in_([l.id for l in links]))
        .order_by(LibTestResult.completed_at.desc()))) if links else []
    return {"links": [_link_out(l) for l in links], "groups": sorted(g for g in groups if g),
            "results": [{"id": r.id, "name": r.student_name, "group": r.group_name, "correct": r.correct_answers,
                         "total": r.total_questions, "percent": round(r.percentage), "warnings": r.warning_count,
                         "seconds": int((r.completed_at - r.started_at).total_seconds()) if r.started_at else None,
                         "at": r.completed_at.isoformat()} for r in res]}


def _link(db: Session, code: str) -> TestLink:
    link = db.scalar(select(TestLink).where(TestLink.unique_hash == code))
    if not link:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if not link.is_valid:
        raise HTTPException(status.HTTP_410_GONE, "link_closed")
    return link


def _class_student(db: Session, link: TestLink, session: str) -> User | None:
    """Ученик этого класса, если он вошёл в DaraLearn (сессия общая на домене). Иначе — гость с именем."""
    if not link.class_id or not session:
        return None
    try:
        uid = int(jwt.decode(session, settings.jwt_secret, algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    member = db.scalar(select(ClassMember).where(ClassMember.class_id == link.class_id, ClassMember.user_id == uid))
    return db.get(User, uid) if member else None


@router.get("/go/{code}")
def open_by_link(code: str, db: Session = Depends(get_db), session: str = Cookie("", alias=COOKIE)) -> dict:
    """Для ученика (без входа): тест без ключа ответов. Вошедший ученик класса — сразу с именем."""
    link = _link(db, code)
    t = _get(db, link.test_id)
    me = _class_student(db, link, session)
    return {"title": t.title, "duration": t.duration, "group_name": link.group_name,
            "me": {"name": me.name} if me else None, "questions": _questions(t, with_key=False)}


class SubmitIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    group_name: str | None = Field(None, max_length=200)
    answers: dict[int, int] = Field(default_factory=dict)  # id вопроса → id выбранного варианта
    seconds: int | None = Field(None, ge=0, le=6 * 3600)
    warnings: int = Field(0, ge=0, le=1000)  # уходы со страницы


def score(t: LibTest, answers: dict[int, int]) -> tuple[int, int, list[dict]]:
    review, correct = [], 0
    for q in t.questions:
        right = next((a.id for a in q.answers if a.is_correct), None)
        ok = right is not None and answers.get(q.id) == right
        correct += ok
        review.append({"question": q.id, "chosen": answers.get(q.id), "correct": right, "ok": ok})
    return correct, len(t.questions), review


@router.post("/go/{code}")
def submit_by_link(code: str, body: SubmitIn, db: Session = Depends(get_db),
                   session: str = Cookie("", alias=COOKIE)) -> dict:
    link = _link(db, code)
    t = _get(db, link.test_id)
    me = _class_student(db, link, session)
    correct, total, review = score(t, body.answers)
    done = utcnow()
    r = LibTestResult(test_id=t.id, link_id=link.id, student_id=me.id if me else None,
                      student_name=me.name if me else body.name.strip(),
                      group_name=(body.group_name or link.group_name or "").strip() or None,
                      correct_answers=correct, total_questions=total,
                      percentage=100.0 * correct / total if total else 0.0, warning_count=body.warnings,
                      started_at=done - timedelta(seconds=body.seconds) if body.seconds is not None else None,
                      completed_at=done)
    link.attempts_count = (link.attempts_count or 0) + 1
    db.add(r)
    db.commit()
    return {"correct": correct, "total": total, "percent": round(r.percentage), "review": review}


@router.post("/{test_id}/check")
def self_check(test_id: int, body: dict[int, int], user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Учитель проходит тест сам (предпросмотр): результат не сохраняется."""
    correct, total, review = score(_get(db, test_id), body)
    return {"correct": correct, "total": total, "percent": round(100 * correct / total) if total else 0,
            "review": review}


# ---------- тесты библиотеки в классе и в карточке ученика

@router.get("/classes/{class_id}")
def class_tests(class_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Ссылки на тесты, выданные этому классу: кто прошёл, средний процент, лучший результат каждого ученика."""
    c = get_class(db, user, class_id)
    kids = class_students(db, c.id)
    links = db.execute(select(TestLink, LibTest).join(LibTest, LibTest.id == TestLink.test_id)
                       .where(TestLink.class_id == c.id).order_by(TestLink.id.desc()).limit(50)).all()
    out = []
    for link, t in links:
        res = list(db.scalars(select(LibTestResult).where(LibTestResult.link_id == link.id)))
        best: dict[int, int] = {}
        for r in res:
            if r.student_id:
                best[r.student_id] = max(best.get(r.student_id, 0), round(r.percentage))
        out.append({**_link_out(link), "test": {"id": t.id, "title": t.title},
                    "created_at": link.created_at.isoformat() if link.created_at else None,
                    "results": len(res), "avg": round(sum(r.percentage for r in res) / len(res)) if res else None,
                    "done": len(best), "students": len(kids),
                    "by_student": [{"id": k.id, "name": k.name, "percent": best.get(k.id)} for k in kids]})
    return {"class": {"id": c.id, "name": c.name}, "links": out}


@router.get("/students/{student_id}")
def student_tests(student_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> list[dict]:
    """Результаты ученика по тестам библиотеки (только пройденные под своим аккаунтом)."""
    s = get_student(db, user, student_id)
    rows = db.execute(select(LibTestResult, LibTest).join(LibTest, LibTest.id == LibTestResult.test_id)
                      .where(LibTestResult.student_id == s.id).order_by(LibTestResult.completed_at.desc()).limit(50)).all()
    return [{"test": {"id": t.id, "title": t.title}, "percent": round(r.percentage), "correct": r.correct_answers,
             "total": r.total_questions, "warnings": r.warning_count, "at": r.completed_at.isoformat()} for r, t in rows]
