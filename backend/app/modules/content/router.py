"""Материалы: Knowledge Graph навыков и связей, база знаний, банк заданий."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import current_user
from app.modules.content.models import Course, Lesson, LessonResource, Subject, Task
from app.modules.content.assets import router as assets_router
from app.modules.content.learning import available_tasks, ensure_help_allowed, expose, exposed_families, family
from app.modules.content.service import courses_of, lessons_of, task_public
from app.modules.school.models import User
from app.modules.state.engine import SkillState, compute_states

router = APIRouter(prefix="/content", tags=["content"])
router.include_router(assets_router)


def _lesson_brief(l: Lesson, s: SkillState) -> dict:
    return {"id": l.id, "slug": l.slug, "title": l.title, "minutes": l.minutes, "prereqs": l.prereqs, **s.as_dict()}


def _progress(lessons: list[Lesson], states: dict[int, SkillState]) -> dict:
    st = [states.get(l.id, SkillState()).status for l in lessons]
    total = len(lessons) or 1
    return {"total": len(lessons), "mastered": st.count("mastered"),
            "learning": st.count("learning") + st.count("gap") + st.count("likely"), "left": st.count("unknown"),
            "percent": round(100 * st.count("mastered") / total)}


@router.get("/subjects")
def subjects(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    states = compute_states(db, user.id)
    out = []
    for s in db.scalars(select(Subject).where(Subject.active).order_by(Subject.order)):
        lessons = lessons_of(db, s.id)
        if not lessons:
            continue  # пилот: ученик не видит предметы без уроков
        nxt = next((l for l in lessons if states.get(l.id, SkillState()).status != "mastered"), None)
        out.append({"slug": s.slug, "title": s.title, "sym": s.sym, "color": s.color, "active": s.active,
                    "courses": len(courses_of(db, s.id)), "progress": _progress(lessons, states),
                    "next": {"slug": nxt.slug, "title": nxt.title} if nxt else None})
    return out


@router.get("/courses")
def courses(subject: str = "math", user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    subj = db.scalar(select(Subject).where(Subject.slug == subject))
    if not subj or not subj.active:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    states = compute_states(db, user.id)
    out = []
    visible = {l.id for l in lessons_of(db, subj.id)}
    for c in courses_of(db, subj.id):
        lessons = list(db.scalars(select(Lesson).where(Lesson.course_id == c.id).order_by(Lesson.order)))
        lessons = [l for l in lessons if l.id in visible]
        if not lessons:
            continue
        out.append({"slug": c.slug, "title": c.title, "description": c.description, "sym": c.sym,
                    "level": c.level, "grade": c.grade, "subject": subj.slug, "subject_title": subj.title,
                    "minutes": sum(l.minutes for l in lessons), "progress": _progress(lessons, states),
                    "lessons": [_lesson_brief(l, states.get(l.id, SkillState())) for l in lessons]})
    return out


@router.get("/lessons/{slug}")
def lesson(slug: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    l = db.scalar(select(Lesson).where(Lesson.slug == slug))
    if not l:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    course = db.get(Course, l.course_id)
    subject = db.get(Subject, course.subject_id)
    if not subject.active:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if subject.slug == "it":
        if l.id not in {x.id for x in lessons_of(db, subject.id)}:
            raise HTTPException(404)
        ensure_help_allowed(db, user.id, [l.id])
    siblings = [x for x in lessons_of(db, subject.id) if x.course_id == course.id]
    states = compute_states(db, user.id)
    practice = available_tasks(db, list(db.scalars(select(Task).where(
        Task.lesson_id == l.id, Task.purpose == "practice").order_by(Task.id))))
    resources = list(db.scalars(select(LessonResource).where(LessonResource.lesson_id == l.id,
        LessonResource.published).order_by(LessonResource.order, LessonResource.id)))
    expose(db, user.id, [family(t) for t in practice if t.content_version_id], "lesson")
    # Worked examples can expose a question family too.
    expose(db, user.id, [f for r in resources for f in r.provenance.get("exposes_families", [])], "lesson_example")
    db.commit()
    prereqs = list(db.scalars(select(Lesson).where(Lesson.slug.in_(l.prereqs)))) if l.prereqs else []
    i = [x.id for x in siblings].index(l.id)
    return {
        "slug": l.slug, "title": l.title, "minutes": l.minutes, "theory": l.theory, "examples": l.examples,
        "subject": subject.slug,
        "resources": [{"id": r.id, "title": r.title, "blocks": r.blocks,
                       "source": {"id": r.source_id, "locator": r.provenance.get("locator", "")}}
                      for r in resources],
        "state": states.get(l.id, SkillState()).as_dict(),
        "practice": [task_public(t) for t in practice],
        "prereqs": [_lesson_brief(p, states.get(p.id, SkillState())) for p in prereqs],
        "course": {"slug": course.slug, "title": course.title, "sym": course.sym,
                   "minutes": sum(x.minutes for x in siblings), "progress": _progress(siblings, states),
                   "lessons": [_lesson_brief(x, states.get(x.id, SkillState())) for x in siblings]},
        "prev": siblings[i - 1].slug if i > 0 else None,
        "next": siblings[i + 1].slug if i + 1 < len(siblings) else None,
    }


@router.get("/quiz-options")
def quiz_options(subject: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    subj = db.scalar(select(Subject).where(Subject.slug == subject, Subject.active))
    if not subj:
        raise HTTPException(404)
    states = compute_states(db, user.id)
    seen = exposed_families(db, user.id)
    out = []
    for lesson in lessons_of(db, subj.id):
        tasks = available_tasks(db, list(db.scalars(select(Task).where(Task.lesson_id == lesson.id))))
        practice = {family(t) for t in tasks if t.purpose == "practice"}
        fresh = {family(t) for t in tasks if t.purpose in ("verification", "diagnostic")} - seen
        verification = {family(t) for t in tasks if t.purpose == "verification"}
        out.append({"slug": lesson.slug, "title": lesson.title,
                    "status": states.get(lesson.id, SkillState()).status,
                    "practice_count": len(practice), "fresh_count": len(fresh),
                    "verification_count": len(verification), "verification_fresh_count": len(verification - seen)})
    return out
