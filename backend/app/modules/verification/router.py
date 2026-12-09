"""Verification / Outcome Engine: диагностика и проверочные тесты без AI, результат обновляет Student State."""
from datetime import date, datetime, timedelta, timezone
import random
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, StrictInt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import current_user, require_role
from app.modules.content.models import Course, Lesson, Subject, Task
from app.modules.content.service import lessons_of, subject_by_slug
from app.modules.content.learning import (attempt_tasks, available_tasks, correct_answer, expose,
    exposed_families, family, snapshot_task, version_payload, ensure_help_allowed)
from app.modules.decisions.service import rec_out, sync_student
from app.modules.events.models import LearningEvent
from app.modules.school.access import class_students, get_class, get_student, visible_classes
from app.modules.school.models import ClassMember, SchoolClass, User
from app.modules.school.router import audit
from app.modules.state.engine import SkillState, compute_states
from app.modules.tutor.models import TutorSession
from app.modules.verification import integrity
from app.modules.verification.bookwork_router import router as bookwork_router
from app.modules.verification.models import AdviserCase, Attempt, Check
from app.modules.verification.service import complete_check, pending_checks, refresh_cases, schedule_check

router = APIRouter(prefix="/verification", tags=["verification"])
router.include_router(bookwork_router)

SECONDS_PER_TASK = 90


class AttemptIn(BaseModel):
    kind: Literal["diagnostic", "verification", "practice"]
    subject: str | None = None
    course: str | None = None
    lesson: str | None = None
    check_id: int | None = None  # проверка, назначенная после помощи
    lessons: list[str] = Field(default_factory=list, max_length=3)
    count: Literal[5, 10] = 5


class SubmitIn(BaseModel):
    answers: dict[str, StrictInt | dict]  # legacy displayed index or typed answer with stable option IDs
    signals: integrity.Signals | None = None

MIN_CHECK_TASKS = 3  # если новых заданий меньше — добавляем давно виденные (с отметкой repeat)


def _tasks_for(db: Session, payload: AttemptIn, subj: Subject, user_id: int) -> tuple[list[Task], Course | None, Lesson | None]:
    course = lesson = None
    if payload.kind == "practice":
        slugs = list(dict.fromkeys(payload.lessons or ([payload.lesson] if payload.lesson else [])))
        if not slugs:
            raise HTTPException(422, "choose_practice_lessons")
        selected = list(db.scalars(select(Lesson).join(Course).where(
            Lesson.slug.in_(slugs), Course.subject_id == subj.id)))
        if len(selected) != len(slugs):
            raise HTTPException(404, "lesson_not_in_subject")
        ensure_help_allowed(db, user_id=user_id, lesson_ids=[l.id for l in selected])
        lesson = selected[0] if len(selected) == 1 else None
        course = db.get(Course, lesson.course_id) if lesson else None
        tasks = list(db.scalars(select(Task).where(Task.lesson_id.in_([l.id for l in selected]),
                                                   Task.purpose == "practice").order_by(Task.id)))
        return tasks, course, lesson
    if payload.kind == "diagnostic":
        # по одному диагностическому заданию на урок: картина по всему предмету
        lessons = lessons_of(db, subj.id)
        tasks = [db.scalar(select(Task).where(Task.lesson_id == l.id, Task.purpose == "diagnostic").order_by(Task.id))
                 for l in lessons]
        return [t for t in tasks if t], None, None
    if payload.lesson:
        lesson = db.scalar(select(Lesson).where(Lesson.slug == payload.lesson))
        if not lesson:
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        if db.get(Course, lesson.course_id).subject_id != subj.id:
            raise HTTPException(404, "lesson_not_in_subject")
        tasks = list(db.scalars(select(Task).where(Task.lesson_id == lesson.id,
                                                   Task.purpose.in_(["verification", "diagnostic"])).order_by(Task.id)))
        return tasks, db.get(Course, lesson.course_id), lesson
    course = db.scalar(select(Course).where(Course.slug == (payload.course or "")))
    if not course:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if course.subject_id != subj.id:
        raise HTTPException(404, "course_not_in_subject")
    lessons = list(db.scalars(select(Lesson).where(Lesson.course_id == course.id).order_by(Lesson.order)))
    tasks = []
    for l in lessons:
        tasks += list(db.scalars(select(Task).where(Task.lesson_id == l.id, Task.purpose == "verification").order_by(Task.id)))
    return tasks, course, None


def _attempt_out(db: Session, a: Attempt) -> dict:
    tasks = attempt_tasks(db, a)
    course = db.get(Course, a.course_id) if a.course_id else None
    lesson = db.get(Lesson, a.lesson_id) if a.lesson_id else None
    subj = db.get(Subject, a.subject_id)
    out = {"id": a.id, "kind": a.kind, "total": a.total, "time_limit": a.time_limit,
           "started_at": a.started_at.isoformat(), "finished": a.finished_at is not None,
           "subject": {"slug": subj.slug, "title": subj.title, "sym": subj.sym},
           "course": {"slug": course.slug, "title": course.title} if course else None,
           "lesson": {"slug": lesson.slug, "title": lesson.title} if lesson else None,
           "lesson_slugs": list(db.scalars(select(Lesson.slug).where(Lesson.id.in_({t.lesson_id for t in tasks.values()})))),
           "tasks": [integrity.public(tasks[i], a.option_order) for i in a.task_ids if i in tasks]}
    if a.finished_at:
        # в базе — исходные индексы вариантов, ученику — в порядке его попытки
        shown = {i: (a.answers.get(str(i)) if version_payload(tasks[i]) else
                     integrity.to_shown(a.option_order, tasks[i], a.answers.get(str(i))))
                 for i in a.task_ids if i in tasks}
        out["score"] = a.score
        out["answers"] = {str(i): c for i, c in shown.items() if c is not None}
        out["results"] = [{"task_id": i, "answer": (version_payload(tasks[i])["answer_spec"] if version_payload(tasks[i])
                           else integrity.to_shown(a.option_order, tasks[i], tasks[i].answer)),
                           "explanation": tasks[i].explanation,
                           "explanation_blocks": (version_payload(tasks[i])["explanation"] if version_payload(tasks[i]) else None),
                           "choice": shown[i], "correct": correct_answer(tasks[i], a.answers.get(str(i)))}
                          for i in a.task_ids if i in tasks]
        out["integrity"] = a.integrity
    return out


def _check_retake(db: Session, user_id: int, course: Course | None, lesson: Lesson | None) -> None:
    """Самостоятельную проверку одного урока (курса) — не чаще раза в сутки: перебором ответы не подобрать."""
    since = datetime.now(timezone.utc) - timedelta(hours=integrity.RETAKE_HOURS)
    q = select(Attempt.finished_at).where(Attempt.user_id == user_id, Attempt.kind == "verification",
                                          Attempt.finished_at >= since)
    q = q.where(Attempt.lesson_id == lesson.id) if lesson else q.where(Attempt.course_id == course.id, Attempt.lesson_id.is_(None))
    last = db.scalar(q.order_by(Attempt.finished_at.desc()).limit(1))
    if last:
        last = last if last.tzinfo else last.replace(tzinfo=timezone.utc)
        retry = last + timedelta(hours=integrity.RETAKE_HOURS)
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"retake_cooldown:{retry.isoformat()}")


@router.post("/attempts", status_code=status.HTTP_201_CREATED)
def start(payload: AttemptIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    # Serialize selection/exposure for the same student across browser tabs.
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    check = None
    if payload.check_id:
        check = db.get(Check, payload.check_id)
        if not check or check.user_id != user.id or check.status != "pending":
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        lesson = db.get(Lesson, check.lesson_id)
        payload = AttemptIn(kind="verification", lesson=lesson.slug)
    # Derive context for old clients; an explicit conflicting subject is always rejected.
    inferred = None
    if payload.lesson or payload.lessons:
        slug = payload.lesson or payload.lessons[0]
        inferred = db.scalar(select(Subject).join(Course).join(Lesson).where(Lesson.slug == slug))
    elif payload.course:
        inferred = db.scalar(select(Subject).join(Course).where(Course.slug == payload.course))
    if inferred and payload.subject and inferred.slug != payload.subject:
        raise HTTPException(422, "subject_mismatch")
    subj = inferred or subject_by_slug(db, payload.subject or "math")
    if not subj or not subj.active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "subject_not_ready")
    tasks, course, lesson = _tasks_for(db, payload, subj, user.id)
    tasks = available_tasks(db, tasks)
    if not tasks:
        if subj.slug == "it":
            raise HTTPException(409, {"code": "insufficient_questions" if payload.kind == "practice" else "insufficient_fresh_questions", "available": 0})
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    previously_seen = exposed_families(db, user.id)
    if payload.kind == "practice" or subj.slug == "it":
        # Translations, copies and worked solutions share a family and cannot duplicate a quiz.
        unique = {}
        for t in tasks:
            unique.setdefault(family(t), t)
        tasks = list(unique.values())
    if payload.kind == "practice":
        if len(tasks) < payload.count:
            raise HTTPException(409, {"code": "insufficient_questions", "available": len(tasks), "requested": payload.count})
        random.shuffle(tasks)
        tasks.sort(key=lambda t: family(t) in previously_seen)
        tasks = tasks[:payload.count]
    elif payload.kind == "verification":
        if not check:
            _check_retake(db, user.id, course, lesson)
        # сначала невиденные задания; давно виденные — только чтобы набрать минимум
        if subj.slug == "it":
            chosen = []
            for lid in dict.fromkeys(t.lesson_id for t in tasks):
                fresh = [t for t in tasks if t.lesson_id == lid and family(t) not in previously_seen]
                if len(fresh) < MIN_CHECK_TASKS:
                    raise HTTPException(409, {"code": "insufficient_fresh_questions", "available": len(fresh),
                                               "required": MIN_CHECK_TASKS, "lesson_id": lid})
                chosen.extend(random.sample(fresh, MIN_CHECK_TASKS))
            tasks = chosen
        else:
            seen = integrity.seen_task_ids(db, user.id)
            fresh = sum(t.id not in seen for t in tasks)
            tasks, _ = integrity.pick_tasks(db, user.id, tasks, max(fresh, min(MIN_CHECK_TASKS, len(tasks))))
    a = Attempt(user_id=user.id, kind=payload.kind, subject_id=subj.id, course_id=course.id if course else None,
                lesson_id=lesson.id if lesson else None, task_ids=[t.id for t in tasks], answers={},
                total=len(tasks), time_limit=len(tasks) * SECONDS_PER_TASK, option_order=integrity.make_order(tasks),
                task_snapshots={str(t.id): snapshot_task(t) for t in tasks},
                integrity={"seen_before": [t.id for t in tasks if family(t) in previously_seen]})
    db.add(a)
    db.flush()
    if check:
        check.attempt_id = a.id
    expose(db, user.id, [family(t) for t in tasks if t.content_version_id], payload.kind)
    db.commit()
    return _attempt_out(db, a)


@router.get("/attempts")
def recent(limit: int = 10, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(Attempt).where(Attempt.user_id == user.id, Attempt.finished_at.is_not(None))
                      .order_by(Attempt.id.desc()).limit(max(1, min(limit, 50))))
    out = []
    for a in rows:
        course = db.get(Course, a.course_id) if a.course_id else None
        lesson = db.get(Lesson, a.lesson_id) if a.lesson_id else None
        subj = db.get(Subject, a.subject_id)
        out.append({"id": a.id, "kind": a.kind, "score": a.score, "total": a.total,
                    "finished_at": a.finished_at.isoformat(),
                    "subject": {"slug": subj.slug, "title": subj.title, "sym": subj.sym, "color": subj.color},
                    "title": (lesson.title if lesson else course.title if course else subj.title)})
    return out


@router.get("/attempts/{attempt_id}")
def get_attempt(attempt_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    a = db.get(Attempt, attempt_id)
    if not a or a.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return _attempt_out(db, a)


@router.post("/attempts/{attempt_id}/submit")
def submit(attempt_id: int, payload: SubmitIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    a = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
    if not a or a.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if a.finished_at:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_finished")
    tasks = attempt_tasks(db, a)
    # повтор считаем до записи ответов этой попытки
    seen = integrity.seen_task_ids(db, user.id)
    repeats = {tid for tid in a.task_ids if tid in seen and not version_payload(tasks[tid])}
    repeats.update((a.integrity or {}).get("seen_before", []))
    base = integrity.flags_for(payload.signals, a.started_at, len(a.task_ids), a.time_limit)
    answers, score = {}, 0
    for tid in a.task_ids:
        if tid not in tasks:
            continue
        rich = version_payload(tasks[tid])
        received = payload.answers.get(str(tid))
        if rich and received is not None and not isinstance(received, dict):
            if received == -1:
                received = None
            else:
                raise HTTPException(422, "typed_answer_required")
        if not rich and received is not None and type(received) is not int:
            raise HTTPException(422, "integer_answer_required")
        choice = received if rich else integrity.to_original(a.option_order, tasks[tid], received)
        if choice is None:
            continue  # без ответа — не событие, а отсутствие данных
        correct = correct_answer(tasks[tid], choice)
        score += correct
        answers[str(tid)] = choice
        db.add(LearningEvent(user_id=user.id, lesson_id=tasks[tid].lesson_id, task_id=tid, attempt_id=a.id,
                             source="practice" if rich and (tid in repeats or "late" in base) else a.kind, correct=correct,
                             choice=None if rich else choice, answer_payload=choice if rich else None,
                             task_version_id=tasks[tid].content_version_id,
                             flags=integrity.event_flags(base, tid, repeats)))
    rows = [{"task_id": tid, "answered": str(tid) in answers, "repeat": tid in repeats,
             "correct": str(tid) in answers and correct_answer(tasks[tid], answers[str(tid)])} for tid in a.task_ids if tid in tasks]
    a.integrity = integrity.record(payload.signals, a.started_at, base, rows)
    a.answers, a.score, a.finished_at = answers, score, datetime.now(timezone.utc)
    db.commit()

    # Once help is available again, late rich answers are practice, never independent evidence.
    expired = "late" in base and any(version_payload(t) for t in tasks.values())
    if expired:
        pending = db.scalar(select(Check).where(Check.attempt_id == a.id, Check.status == "pending"))
        if pending:
            pending.attempt_id = None
    outcome = None if expired else complete_check(db, a)
    lessons = lessons_of(db, a.subject_id)
    recs = sync_student(db, user.id, lessons)
    db.commit()
    out = _attempt_out(db, a)
    states = compute_states(db, user.id)
    touched = {tasks[t].lesson_id for t in a.task_ids if t in tasks}
    out["skills"] = [{"slug": l.slug, "title": l.title, **states.get(l.id, SkillState()).as_dict()}
                     for l in lessons if l.id in touched]
    by_id = {l.id: l for l in lessons}
    out["recommendations"] = [rec_out(r, by_id, states) for r in recs[:3]]
    out["outcome"] = ({"before": outcome.before, "after": outcome.after, "helped": outcome.helped} if outcome else None)
    return out


# ---------- Отложенные проверки ----------

class AssignIn(BaseModel):
    lesson: str


class CaseIn(BaseModel):
    status: Literal["open", "watching", "closed"] | None = None
    next_step: str | None = None
    watch_until: date | None = None


def _check_out(c: Check, lesson: Lesson) -> dict:
    now = datetime.now(timezone.utc)
    return {"id": c.id, "lesson": {"slug": lesson.slug, "title": lesson.title}, "reason": c.reason,
            "due_at": c.due_at.isoformat(), "due": c.due_at <= now}


RUNS_LIMIT = 30


@router.get("/students/{student_id}/runs")
def student_runs(student_id: int, user: User = Depends(require_role("teacher", "curator")),
                 db: Session = Depends(get_db)) -> list[dict]:
    """Как ученик проходил проверки (тесты, диагностика, этапы 7–9 Tutor): время всего и на каждом задании,
    уходы со страницы, отметки честности. Время по заданиям и уходы присылает браузер; общее время — сервер."""
    s = get_student(db, user, student_id)
    runs = []
    for a in db.scalars(select(Attempt).where(Attempt.user_id == s.id, Attempt.finished_at.is_not(None))
                        .order_by(Attempt.finished_at.desc()).limit(RUNS_LIMIT)):
        lesson = db.get(Lesson, a.lesson_id) if a.lesson_id else None
        course = db.get(Course, a.course_id) if a.course_id else None
        title = lesson.title if lesson else course.title if course else db.get(Subject, a.subject_id).title
        runs.append({"kind": a.kind, "id": a.id, "title": title, "finished_at": a.finished_at, "score": a.score,
                     "total": a.total, "time_limit": a.time_limit, "integrity": a.integrity})
    for t in db.scalars(select(TutorSession).where(TutorSession.user_id == s.id, TutorSession.check_started_at.is_not(None),
                                                   TutorSession.result.is_not(None))
                        .order_by(TutorSession.finished_at.desc()).limit(RUNS_LIMIT)):
        lesson = db.get(Lesson, t.lesson_id) if t.lesson_id else None
        rows = (t.check_integrity or {}).get("tasks", [])
        runs.append({"kind": "tutor", "id": t.id, "title": lesson.title if lesson else "", "finished_at": t.finished_at,
                     "score": sum(1 for r in rows if r.get("correct")) if rows else None,
                     "total": len(t.check_task_ids or []), "time_limit": None, "integrity": t.check_integrity})
    runs.sort(key=lambda r: r["finished_at"], reverse=True)
    runs = runs[:RUNS_LIMIT]
    ids = {r["task_id"] for run in runs for r in (run["integrity"] or {}).get("tasks", [])}
    questions = {i: q for i, q in db.execute(select(Task.id, Task.question).where(Task.id.in_(ids)))} if ids else {}
    out = []
    for run in runs:
        ig = run.pop("integrity") or {}
        out.append({**run, "finished_at": run["finished_at"].isoformat(),
                    "spent": ig.get("spent"), "away_count": ig.get("away_count", 0), "away_seconds": ig.get("away_seconds", 0),
                    "flags": ig.get("flags", []), "repeats": ig.get("repeats", 0), "recorded": bool(ig),
                    "tasks": [{**r, "question": questions.get(r["task_id"])} for r in ig.get("tasks", [])]})
    return out


@router.get("/checks")
def my_checks(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [_check_out(c, db.get(Lesson, c.lesson_id)) for c in pending_checks(db, user.id)]


@router.post("/classes/{class_id}/assign", status_code=status.HTTP_201_CREATED)
def assign_check(class_id: int, payload: AssignIn, user: User = Depends(require_role("teacher")),
                 db: Session = Depends(get_db)) -> dict:
    """Учитель назначает проверку навыка всему классу — она сразу доступна ученикам."""
    c = get_class(db, user, class_id)
    lesson = db.scalar(select(Lesson).where(Lesson.slug == payload.lesson))
    if not lesson:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    now = datetime.now(timezone.utc)
    n = sum(1 for s in class_students(db, c.id) if schedule_check(db, s.id, lesson.id, "teacher", due=now))
    audit(db, user, "check.assign", "class", c.id, lesson=lesson.slug, count=n)
    db.commit()
    return {"assigned": n}


# ---------- Adviser Lite ----------

def _case_out(db: Session, case: AdviserCase) -> dict:
    s = db.get(User, case.user_id)
    cls = db.execute(select(ClassMember.class_id).where(ClassMember.user_id == s.id)).scalars().first()
    c = db.get(SchoolClass, cls) if cls else None
    return {"id": case.id, "status": case.status, "plan_rate": case.plan_rate, "reason": case.reason,
            "next_step": case.next_step, "watch_until": case.watch_until.isoformat() if case.watch_until else None,
            "created_at": case.created_at.isoformat(), "updated_at": case.updated_at.isoformat() if case.updated_at else None,
            "student": {"id": s.id, "name": s.name, "class": c.name if c else None}}


@router.get("/adviser")
def adviser_queue(include_closed: bool = False, user: User = Depends(require_role("curator")),
                  db: Session = Depends(get_db)) -> list[dict]:
    students: dict[int, User] = {}
    for c in visible_classes(db, user):
        for s in class_students(db, c.id):
            students[s.id] = s
    refresh_cases(db, list(students.values()))
    db.commit()
    stmt = select(AdviserCase).where(AdviserCase.user_id.in_(students.keys() or {-1}))
    if not include_closed:
        stmt = stmt.where(AdviserCase.status != "closed")
    rows = sorted(db.scalars(stmt), key=lambda x: (x.status != "open", x.plan_rate))
    return [_case_out(db, x) for x in rows]


@router.patch("/adviser/{case_id}")
def update_case(case_id: int, payload: CaseIn, user: User = Depends(require_role("curator")),
                db: Session = Depends(get_db)) -> dict:
    case = db.get(AdviserCase, case_id)
    if not case:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    get_student(db, user, case.user_id)  # проверка доступа
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(case, k, v)
    case.curator_id = user.id
    audit(db, user, "adviser.update", "adviser_case", case.id, **{k: str(v) for k, v in payload.model_dump(exclude_none=True).items()})
    db.commit()
    return _case_out(db, case)
