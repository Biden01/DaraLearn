"""Таблица учеников для учителя: показатели за период, сгруппированные по четырём критериям, и оценка по каждому.

Критерии и откуда данные:
- activity (активность): время на сайте (ActivityDay, сигнал браузера раз в минуту), активные дни, решено задач;
- success (успеваемость): прогресс по темам (Proof Engine), точность в проверках без помощи за период, пробелы;
- speed (скорость): среднее время на задание в проверках (integrity.record: тесты, диагностика, этапы 7–9 Tutor),
  доля «слишком быстрых» ответов;
- trust (доверие): итог state/trust.py по темам предмета класса, сколько проверок с уходом со страницы.

Оценка критерия: good | ok | bad | none (нет данных). Пороги — константы ниже; учитель видит их в подсказке.
"""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.content.service import lessons_of, subject_by_slug
from app.modules.events.models import ActivityDay, LearningEvent
from app.modules.school.access import class_students
from app.modules.school.models import SchoolClass
from app.modules.state.engine import SkillState, compute_states
from app.modules.state.trust import Trust, compute_trust, overall as trust_overall
from app.modules.tutor.models import TutorSession
from app.modules.verification.integrity import FAST_SECONDS_PER_TASK
from app.modules.verification.models import Attempt

LOCAL_TZ = timezone(timedelta(hours=5))  # Казахстан
PERIODS = (7, 30)

ACTIVE_GOOD, ACTIVE_OK = 0.5, 0.25      # доля активных дней в периоде
ACC_GOOD, ACC_OK = 0.75, 0.5            # точность в проверках
FAST_OK, FAST_BAD = 0.1, 0.3            # доля «слишком быстрых» ответов: до FAST_OK — хорошо, больше FAST_BAD — плохо
TRUST_GRADE = {"high": "good", "medium": "ok", "low": "bad", "insufficient": "none"}


def _grade_ratio(v: float | None, good: float, ok: float) -> str:
    if v is None:
        return "none"
    return "good" if v >= good else "ok" if v >= ok else "bad"


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def build_table(db: Session, classes: list[SchoolClass], days: int) -> dict:
    today = datetime.now(LOCAL_TZ).date()
    first = today - timedelta(days=days - 1)
    since = datetime.combine(first, datetime.min.time(), LOCAL_TZ)
    pairs = [(c, s) for c in classes for s in class_students(db, c.id)]
    ids = list({s.id for _, s in pairs}) or [-1]

    site: dict[int, int] = {}
    active: dict[int, set[date]] = {}
    for uid, day, sec in db.execute(select(ActivityDay.user_id, ActivityDay.day, ActivityDay.seconds)
                                    .where(ActivityDay.user_id.in_(ids), ActivityDay.day >= first)):
        site[uid] = site.get(uid, 0) + sec
        if sec > 0:
            active.setdefault(uid, set()).add(day)

    answers: dict[int, int] = {}
    checked: dict[int, list[int]] = {}  # [ответов в проверках, верных]
    for uid, at, correct, src in db.execute(select(LearningEvent.user_id, LearningEvent.created_at, LearningEvent.correct,
                                                   LearningEvent.source)
                                            .where(LearningEvent.user_id.in_(ids), LearningEvent.created_at >= since,
                                                   LearningEvent.source != "import")):
        answers[uid] = answers.get(uid, 0) + 1
        active.setdefault(uid, set()).add(_aware(at).astimezone(LOCAL_TZ).date())
        if src != "practice":
            c = checked.setdefault(uid, [0, 0])
            c[0] += 1
            c[1] += bool(correct)

    # время по заданиям и уходы — из записей о прохождении проверок
    timing: dict[int, dict] = {}

    def add_run(uid: int, ig: dict | None) -> None:
        if not ig:
            return
        t = timing.setdefault(uid, {"secs": [], "runs": 0, "away_runs": 0})
        t["runs"] += 1
        t["away_runs"] += bool(ig.get("away_count"))
        t["secs"] += [r["seconds"] for r in ig.get("tasks", []) if r.get("answered") and r.get("seconds") is not None]

    for a in db.scalars(select(Attempt).where(Attempt.user_id.in_(ids), Attempt.finished_at >= since)):
        add_run(a.user_id, a.integrity)
    for s in db.scalars(select(TutorSession).where(TutorSession.user_id.in_(ids), TutorSession.finished_at >= since,
                                                   TutorSession.check_started_at.is_not(None))):
        add_run(s.user_id, s.check_integrity)

    lessons_cache: dict[str, list] = {}
    states_cache: dict[int, dict] = {}
    trust_cache: dict[int, dict] = {}
    rows = []
    for c, s in pairs:
        lessons = lessons_cache.setdefault(c.subject, lessons_of(db, subject_by_slug(db, c.subject).id))
        st = states_cache.setdefault(s.id, compute_states(db, s.id))
        tr = trust_cache.setdefault(s.id, compute_trust(db, s.id))
        cells = [st.get(l.id, SkillState()) for l in lessons]
        mastered = sum(x.status == "mastered" for x in cells)
        trust = trust_overall([tr.get(l.id, Trust()) for l in lessons])

        n_active = len(active.get(s.id, set()))
        n_answers = answers.get(s.id, 0)
        chk = checked.get(s.id)
        accuracy = round(chk[1] / chk[0], 2) if chk else None
        tm = timing.get(s.id, {"secs": [], "runs": 0, "away_runs": 0})
        secs = tm["secs"]
        avg_sec = round(sum(secs) / len(secs)) if secs else None
        fast = round(sum(x < FAST_SECONDS_PER_TASK for x in secs) / len(secs), 2) if secs else None

        grades = {
            "activity": _grade_ratio(n_active / days, ACTIVE_GOOD, ACTIVE_OK),
            "success": _grade_ratio(accuracy, ACC_GOOD, ACC_OK),
            "speed": "none" if fast is None else "bad" if fast > FAST_BAD else "ok" if fast > FAST_OK else "good",
            "trust": TRUST_GRADE[trust["level"]],
        }
        rows.append({
            "id": s.id, "name": s.name, "class_id": c.id, "class_name": c.name,
            "activity": {"site_seconds": site.get(s.id, 0), "active_days": n_active, "answers": n_answers,
                         "per_day": round(n_answers / n_active, 1) if n_active else 0},
            "success": {"percent": round(100 * mastered / (len(lessons) or 1)), "mastered": mastered, "total": len(lessons),
                        "gaps": sum(x.status == "gap" for x in cells), "accuracy": accuracy, "checked": chk[0] if chk else 0},
            "speed": {"avg_seconds": avg_sec, "fast_share": fast, "timed": len(secs)},
            "trust": {"level": trust["level"], "counts": trust["counts"], "runs": tm["runs"], "away_runs": tm["away_runs"]},
            "grades": grades,
        })
    return {"classes": [{"id": c.id, "name": c.name} for c in classes], "days": days, "from": first.isoformat(),
            "today": today.isoformat(), "students": rows,
            "thresholds": {"active_good": ACTIVE_GOOD, "active_ok": ACTIVE_OK, "acc_good": ACC_GOOD, "acc_ok": ACC_OK,
                           "fast_ok": FAST_OK, "fast_bad": FAST_BAD, "fast_seconds": FAST_SECONDS_PER_TASK}}
