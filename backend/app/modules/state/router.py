"""Proof Engine и Student State: уверенность оценки, динамика, последняя проверка; практика и независимая проверка учитываются отдельно."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import current_user, require_role
from app.modules.content.service import lessons_of, subject_by_slug
from app.modules.decisions.engine import next_step
from app.modules.decisions.models import Recommendation
from app.modules.decisions.service import rec_out, sync_student
from app.modules.events.models import LearningEvent
from app.modules.plan import rules as plan_rules
from app.modules.plan.attendance import attendance_for
from app.modules.school.access import class_students, get_class, get_student, visible_classes
from app.modules.school.models import User
from app.modules.state.engine import SkillState, compute_states
from app.modules.state.table import PERIODS, build_table
from app.modules.state.trust import Trust, compute_trust, overall as trust_overall
from app.modules.verification.models import Attempt
from app.modules.verification.service import count_checks_due, outcome_stats, plan_rate

router = APIRouter(prefix="/state", tags=["state"])

LOCAL_TZ = timezone(timedelta(hours=5))  # Казахстан


def _local_day(dt: datetime) -> date:
    return dt.astimezone(LOCAL_TZ).date()


@router.get("/me")
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return build_dashboard(db, user)


@router.get("/students/{student_id}")
def student_dashboard(student_id: int, user: User = Depends(require_role("teacher", "curator", "parent")),
                      db: Session = Depends(get_db)) -> dict:
    s = get_student(db, user, student_id)
    out = build_dashboard(db, s)
    out["student"] = {"id": s.id, "name": s.name, "grade": s.grade, "login": s.login, "email": s.email}
    rate, total = plan_rate(db, s.id)
    out["plan"] = {"rate": round(rate, 2), "items": total}
    out["outcomes"] = outcome_stats(db, {s.id})
    return out


@router.get("/classes/{class_id}/live")
def class_live_view(class_id: int, user: User = Depends(require_role("teacher", "curator")),
                    db: Session = Depends(get_db)) -> dict:
    """Живой экран урока: статус каждого ученика сейчас (позвал / застрял / работает / отошёл / не заходил)."""
    from app.modules.state.live import class_live
    c = get_class(db, user, class_id)
    return class_live(db, c, class_students(db, c.id))


def _class_lesson(db: Session, user: User, class_id: int, slug: str):
    c = get_class(db, user, class_id)
    lesson = next((l for l in lessons_of(db, subject_by_slug(db, c.subject).id) if l.slug == slug), None)
    if not lesson:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return c, lesson


@router.get("/classes/{class_id}/assist")
def class_assist(class_id: int, lesson: str, user: User = Depends(require_role("teacher", "curator")),
                 db: Session = Depends(get_db)) -> dict:
    """Помощник учителя: кто с пробелом, ошибки класса, квиз на 5 минут и exit ticket из банка (без ИИ)."""
    from app.modules.state import assist
    c, l = _class_lesson(db, user, class_id, lesson)
    stats = assist.class_skill(db, c, class_students(db, c.id), l)
    return {"class": {"id": c.id, "name": c.name, "grade": c.grade, "subject": c.subject},
            "lesson": {"slug": l.slug, "title": l.title}, **stats,
            "quiz": assist.pick_tasks(db, l, assist.QUIZ_N, ("practice", "verification")),
            "exit": assist.pick_tasks(db, l, assist.EXIT_N, ("verification",))}


class AssistPlanIn(BaseModel):
    lesson: str = Field(max_length=80)
    lang: Literal["kk", "ru"] = "ru"


@router.post("/classes/{class_id}/assist/plan")
def class_assist_plan(class_id: int, payload: AssistPlanIn, user: User = Depends(require_role("teacher", "curator")),
                      db: Session = Depends(get_db)) -> dict:
    """План группового объяснения на 10 минут: ИИ по теории навыка и ошибкам класса. Тратит кредиты DaraUstaz."""
    from app.modules.library.ai_tools import ask
    from app.modules.school.router import audit
    from app.modules.state import assist
    c, l = _class_lesson(db, user, class_id, payload.lesson)
    if not (l.theory.get("ru") or l.theory.get("kk")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "no_theory")
    system, messages = assist.plan_prompt(l, assist.class_skill(db, c, class_students(db, c.id), l), payload.lang)
    text = ask(db, user, "class_assist", system, messages)
    audit(db, user, "assist.plan", "lesson", l.id, class_id=c.id)
    db.commit()
    return {"text": text}


@router.get("/classes/{class_id}")
def class_map(class_id: int, user: User = Depends(require_role("teacher", "curator")), db: Session = Depends(get_db)) -> dict:
    """Тепловая карта «ученики × навыки» и сводка по классу."""
    c = get_class(db, user, class_id)
    lessons = lessons_of(db, subject_by_slug(db, c.subject).id)
    students = class_students(db, c.id)
    rows, gaps = [], {l.id: 0 for l in lessons}
    for s in students:
        st = compute_states(db, s.id)
        cells = []
        for l in lessons:
            x = st.get(l.id, SkillState())
            gaps[l.id] += x.status == "gap"
            cells.append({"status": x.status, "proof": round(x.indep, 2), "n": x.n_indep})
        mastered = sum(cell["status"] == "mastered" for cell in cells)
        rows.append({"id": s.id, "name": s.name, "cells": cells, "mastered": mastered,
                     "percent": round(100 * mastered / (len(lessons) or 1))})
    open_recs = db.scalar(select(func.count()).select_from(Recommendation).where(
        Recommendation.user_id.in_([s.id for s in students] or [-1]), Recommendation.status == "new")) or 0
    return {"class": {"id": c.id, "name": c.name, "grade": c.grade, "subject": c.subject},
            "lessons": [{"slug": l.slug, "title": l.title, "gaps": gaps[l.id]} for l in lessons],
            "students": rows, "new_recommendations": open_recs,
            "outcomes": outcome_stats(db, {s.id for s in students})}


def build_dashboard(db: Session, user: User, subject: str = "math") -> dict:
    subj = subject_by_slug(db, subject)
    lessons = lessons_of(db, subj.id)
    recs_db = sync_student(db, user.id, lessons)
    db.commit()
    states = compute_states(db, user.id)
    by_id = {l.id: l for l in lessons}
    recs = [rec_out(r, by_id, states) for r in recs_db]
    st = [states.get(l.id, SkillState()) for l in lessons]
    trusts = compute_trust(db, user.id)
    tr = [trusts.get(l.id, Trust()) for l in lessons]

    # активность: число ответов по дням
    today = datetime.now(LOCAL_TZ).date()
    since = datetime.combine(today - timedelta(days=370), datetime.min.time(), LOCAL_TZ)
    events = db.execute(select(LearningEvent.created_at, LearningEvent.correct, LearningEvent.source)
                        .where(LearningEvent.user_id == user.id, LearningEvent.created_at >= since)).all()
    per_day: dict[date, int] = {}
    for at, _, _ in events:
        d = _local_day(at)
        per_day[d] = per_day.get(d, 0) + 1
    week_start = today - timedelta(days=today.weekday())
    week = [per_day.get(week_start + timedelta(days=i), 0) for i in range(7)]
    month = [sum(per_day.get(today - timedelta(days=7 * w + i), 0) for i in range(7)) for w in range(3, -1, -1)]
    year = []
    for m in range(5, -1, -1):
        y, mo = today.year, today.month - m
        while mo <= 0:
            y, mo = y - 1, mo + 12
        year.append({"m": mo, "v": sum(v for d, v in per_day.items() if d.year == y and d.month == mo)})

    # серия — та же, что в посещаемости: учебные дни подряд с выполненным шагом плана, выходные не рвут
    streak = attendance_for(db, [user], today, plan_rules.ATTENDANCE_STUDENT_DAYS)[user.id]["streak"]

    def accuracy(start: date, end: date) -> float | None:
        xs = [c for at, c, src in events if src != "practice" and start <= _local_day(at) < end]
        return round(sum(xs) / len(xs), 2) if xs else None

    tests = db.scalar(select(func.count()).select_from(Attempt).where(Attempt.user_id == user.id,
                                                                       Attempt.finished_at.is_not(None))) or 0
    perfect = db.scalar(select(func.count()).select_from(Attempt).where(
        Attempt.user_id == user.id, Attempt.finished_at.is_not(None), Attempt.score == Attempt.total)) or 0
    mastered = sum(s.status == "mastered" for s in st)
    week_done = sum(week)
    return {
        "lessons": [{"slug": l.slug, "title": l.title, **s.as_dict(), "trust": t.as_dict()} for l, s, t in zip(lessons, st, tr)],
        "trust": trust_overall(tr),
        "progress": {"total": len(lessons), "mastered": mastered,
                     "percent": round(100 * mastered / (len(lessons) or 1)),
                     "known": sum(s.status != "unknown" for s in st)},
        "next": _next(lessons, states, recs),
        "recommendations": recs[:5],
        "checks_due": count_checks_due(db, user.id),
        "activity": {"week": week, "month": month, "year": year, "streak": streak},
        "stats": {"tasks": len(events), "tests": tests, "mastered": mastered,
                  "acc_this_week": accuracy(week_start, today + timedelta(days=1)),
                  "acc_last_week": accuracy(week_start - timedelta(days=7), week_start)},
        "goal": {"target": user.weekly_goal, "done": week_done},
        "achievements": {"first_step": len(events) > 0, "perfect_test": perfect > 0, "streak5": streak >= 5,
                         "diagnostic": db.scalar(select(func.count()).select_from(Attempt).where(
                             Attempt.user_id == user.id, Attempt.kind == "diagnostic",
                             Attempt.finished_at.is_not(None))) > 0,
                         "five_mastered": mastered >= 5, "all_mastered": mastered == len(lessons) and mastered > 0},
    }


def _next(lessons, states, recs: list[dict]) -> dict:
    """Главный шаг: сохранённая рекомендация (с решением учителя) или правило next_step."""
    rule_recs = [{**r, "status": r["skill_status"]} for r in recs]
    step = next_step(lessons, states, rule_recs)
    if step.get("action") not in ("diagnostic", "done") and recs and recs[0]["priority"] >= 2:
        return recs[0]
    return step


@router.get("/table")
def students_table(class_id: int | None = None, days: int = 7, user: User = Depends(require_role("teacher", "curator")),
                   db: Session = Depends(get_db)) -> dict:
    """Таблица учеников: активность, успеваемость, скорость, доверие за 7 или 30 дней (state/table.py)."""
    if days not in PERIODS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "days")
    classes = [get_class(db, user, class_id)] if class_id else visible_classes(db, user)
    return build_table(db, classes, days)


@router.get("/progress")
def students_progress(class_id: int | None = None, user: User = Depends(require_role("teacher", "curator")),
                      db: Session = Depends(get_db)) -> dict:
    """Анализ и трек прогресса учеников учителя: освоение тем сейчас, недельная активность и точность
    за 6 недель, последние тесты. Одна строка на пару «ученик × класс»."""
    classes = [get_class(db, user, class_id)] if class_id else visible_classes(db, user)
    today = datetime.now(LOCAL_TZ).date()
    week0 = today - timedelta(days=today.weekday()) - timedelta(weeks=5)  # понедельник 6 недель назад
    pairs = [(c, s) for c in classes for s in class_students(db, c.id)]
    ids = list({s.id for _, s in pairs}) or [-1]

    events = db.execute(select(LearningEvent.user_id, LearningEvent.created_at, LearningEvent.correct, LearningEvent.source)
                        .where(LearningEvent.user_id.in_(ids),
                               LearningEvent.created_at >= datetime.combine(week0, datetime.min.time(), LOCAL_TZ))).all()
    last_any = dict(db.execute(select(LearningEvent.user_id, func.max(LearningEvent.created_at))
                               .where(LearningEvent.user_id.in_(ids)).group_by(LearningEvent.user_id)).all())
    tests: dict[int, list] = {}
    for a in db.scalars(select(Attempt).where(Attempt.user_id.in_(ids), Attempt.finished_at.is_not(None))
                        .order_by(Attempt.finished_at)):
        tests.setdefault(a.user_id, []).append({"day": _local_day(a.finished_at).isoformat(), "kind": a.kind,
                                                "pct": round(100 * (a.score or 0) / (a.total or 1))})

    per: dict[int, dict] = {}
    for uid_, at, correct, src in events:
        d = _local_day(at)
        p_ = per.setdefault(uid_, {"weeks": [[0, 0, 0] for _ in range(6)], "days": set()})
        w = min(5, max(0, (d - week0).days // 7))
        p_["weeks"][w][0] += 1  # ответов за неделю
        if src != "practice":
            p_["weeks"][w][1] += 1
            p_["weeks"][w][2] += bool(correct)
        if d > today - timedelta(days=14):
            p_["days"].add(d)

    states_cache: dict[int, dict] = {}
    lessons_cache: dict[str, list] = {}
    rows = []
    for c, s in pairs:
        lessons = lessons_cache.setdefault(c.subject, lessons_of(db, subject_by_slug(db, c.subject).id))
        st = states_cache.setdefault(s.id, compute_states(db, s.id))
        cells = [st.get(l.id, SkillState()) for l in lessons]
        mastered = sum(x.status == "mastered" for x in cells)
        p_ = per.get(s.id, {"weeks": [[0, 0, 0] for _ in range(6)], "days": set()})
        rows.append({
            "id": s.id, "name": s.name, "class_id": c.id, "class_name": c.name,
            "percent": round(100 * mastered / (len(lessons) or 1)), "mastered": mastered, "total": len(lessons),
            "gaps": sum(x.status == "gap" for x in cells),
            "weeks": [{"start": (week0 + timedelta(weeks=i)).isoformat(), "answers": a,
                       "accuracy": round(ok / n, 2) if n else None} for i, (a, n, ok) in enumerate(p_["weeks"])],
            "active_days_14": len(p_["days"]),
            "last_active": _local_day(last_any[s.id]).isoformat() if s.id in last_any else None,
            "tests": tests.get(s.id, [])[-6:],
        })
    return {"classes": [{"id": c.id, "name": c.name} for c in classes], "students": rows, "today": today.isoformat()}
