"""Version selection, historical snapshots, exposure and access rules for learning content."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, object_session

from app.modules.content.models import Course, Lesson, QuestionExposure, Subject, Task, TaskVersion
from app.modules.content.schema import grade


def version_payload(task) -> dict | None:
    if hasattr(task, "rich"):
        return task.rich
    if not task.content_version_id:
        return None
    db = object_session(task)
    version = db.get(TaskVersion, task.content_version_id) if db else None
    if not version or not version.published or version.task_id != task.id:
        raise HTTPException(404, "content_not_published")
    return version.payload


def available_tasks(db: Session, tasks: list[Task]) -> list[Task]:
    ids = {t.content_version_id for t in tasks if t.content_version_id}
    published = set(db.scalars(select(TaskVersion.id).where(TaskVersion.id.in_(ids), TaskVersion.published))) if ids else set()
    return [t for t in tasks if not t.content_version_id or t.content_version_id in published]


def snapshot_task(task: Task) -> dict:
    return {"id": task.id, "lesson_id": task.lesson_id, "question": task.question,
            "options": task.options, "answer": task.answer, "explanation": task.explanation,
            "option_errors": task.option_errors,
            "content_version_id": task.content_version_id, "rich": version_payload(task)}


def attempt_tasks(db: Session, attempt) -> dict:
    if attempt.task_snapshots is not None:
        return {int(k): SimpleNamespace(**v) for k, v in attempt.task_snapshots.items()}
    return {t.id: t for t in db.scalars(select(Task).where(Task.id.in_(attempt.task_ids)))}


def correct_answer(task, answer) -> bool:
    rich = version_payload(task)
    return grade(rich, answer) if rich else type(answer) is int and answer == task.answer


def family(task) -> str:
    rich = version_payload(task)
    return rich["family"] if rich else f"legacy:{task.id}"


def exposed_families(db: Session, user_id: int) -> set[str]:
    return set(db.scalars(select(QuestionExposure.family).where(QuestionExposure.user_id == user_id)))


def expose(db: Session, user_id: int, families, reason: str) -> None:
    for item in set(families):
        db.execute(insert(QuestionExposure).values(user_id=user_id, family=item, reason=reason)
                   .on_conflict_do_nothing(index_elements=["user_id", "family"]))


def lesson_subject(db: Session, lesson_id: int) -> Subject:
    return db.scalar(select(Subject).join(Course).join(Lesson).where(Lesson.id == lesson_id))


def ensure_help_allowed(db: Session, user_id: int, lesson_ids: list[int]) -> None:
    """Prevent a second tab/session from opening lesson answers during an independent check."""
    from app.modules.tutor.models import TutorSession
    from app.modules.verification.models import Attempt

    now = datetime.now(timezone.utc)
    attempts = db.scalars(select(Attempt).where(Attempt.user_id == user_id, Attempt.finished_at.is_(None),
                                                Attempt.kind.in_(["diagnostic", "verification"])))
    for a in attempts:
        start = a.started_at if a.started_at.tzinfo else a.started_at.replace(tzinfo=timezone.utc)
        if now > start + timedelta(seconds=a.time_limit + 60):
            continue
        task_lessons = {t.lesson_id for t in attempt_tasks(db, a).values()}
        if task_lessons.intersection(lesson_ids):
            raise HTTPException(409, "independent_check_in_progress")
    # Tutor checks use the same independent-evidence policy.
    checks = db.scalars(select(TutorSession).where(TutorSession.user_id == user_id,
        TutorSession.lesson_id.in_(lesson_ids), TutorSession.check_started_at.is_not(None),
        TutorSession.result.is_(None)))
    for check in checks:
        start = check.check_started_at
        start = start if start.tzinfo else start.replace(tzinfo=timezone.utc)
        if now < start + timedelta(minutes=30):
            raise HTTPException(409, "independent_check_in_progress")
