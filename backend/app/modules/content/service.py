"""Общие выборки по материалам."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.content.models import Course, Lesson, LessonResource, Subject, Task


def subject_by_slug(db: Session, slug: str) -> Subject | None:
    return db.scalar(select(Subject).where(Subject.slug == slug))


def courses_of(db: Session, subject_id: int) -> list[Course]:
    return list(db.scalars(select(Course).where(Course.subject_id == subject_id).order_by(Course.order)))


def lessons_of(db: Session, subject_id: int) -> list[Lesson]:
    """Уроки предмета в порядке курса и урока."""
    stmt = (select(Lesson).join(Course, Lesson.course_id == Course.id)
            .where(Course.subject_id == subject_id).order_by(Course.order, Lesson.order))
    subject = db.get(Subject, subject_id)
    if subject and subject.slug == "it":
        stmt = stmt.where(select(LessonResource.id).where(LessonResource.lesson_id == Lesson.id,
            LessonResource.published).exists())
    return list(db.scalars(stmt))


def task_public(t: Task) -> dict:
    """Задание без правильного ответа."""
    from app.modules.content.learning import version_payload
    out = {"id": t.id, "question": t.question, "options": t.options, "lesson_id": t.lesson_id}
    rich = version_payload(t)
    if rich:
        out["content"] = {"version_id": t.content_version_id, "kind": rich["kind"],
                          "question": rich["question"], "options": rich["options"],
                          "normalization": rich["answer_spec"].get("normalization", "exact")}
    return out


def set_theory(lesson: Lesson, theory: dict) -> None:
    """Меняет теорию навыка; если текст изменился, отметка учителя снимается — проверять заново."""
    if lesson.theory == theory:
        return
    lesson.theory = theory
    lesson.theory_ok, lesson.theory_ok_at, lesson.theory_ok_by = False, None, None
