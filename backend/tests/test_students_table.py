"""Таблица учеников для учителя (state/table.py) и время на сайте (/events/ping)."""
from datetime import datetime, timedelta, timezone

from app.modules.events.models import ActivityDay
from tests.conftest import answer_all, diagnostic, register


def test_ping_counts_time_between_close_signals(db):
    kid = register()
    me = kid.ok("GET", "/api/auth/me")["id"]
    kid.ok("POST", "/api/events/ping", 204)
    row = db.query(ActivityDay).filter(ActivityDay.user_id == me).one()
    assert row.seconds == 0, "первый сигнал только начинает отсчёт"
    row.last_ping_at = datetime.now(timezone.utc) - timedelta(seconds=60)
    db.commit()
    kid.ok("POST", "/api/events/ping", 204)
    db.refresh(row)
    assert 59 <= row.seconds <= 62
    # долгий перерыв (ученик уходил) не засчитываем
    row.last_ping_at = datetime.now(timezone.utc) - timedelta(minutes=30)
    db.commit()
    kid.ok("POST", "/api/events/ping", 204)
    db.refresh(row)
    assert row.seconds <= 62


def test_teacher_table_criteria(school, db):
    teacher = school["teacher"]
    kid = register(code=school["class"]["code"], name="Айгерим")
    idle = register(code=school["class"]["code"], name="Бекзат")
    me = kid.ok("GET", "/api/auth/me")["id"]
    kid.ok("POST", "/api/events/ping", 204)
    row = db.query(ActivityDay).filter(ActivityDay.user_id == me).one()
    row.seconds = 3600
    db.commit()
    diagnostic(kid)
    a = kid.ok("POST", "/api/verification/attempts", 201, json={"kind": "verification", "subject": "math", "lesson": "sqrt"})
    tasks = {str(t["id"]): {"seconds": 2} for t in a["tasks"]}  # всё «слишком быстро»
    kid.ok("POST", f"/api/verification/attempts/{a['id']}/submit",
           json={"answers": answer_all(a["tasks"]), "signals": {"away_count": 1, "away_seconds": 30, "tasks": tasks}})

    d = teacher.ok("GET", f"/api/state/table?days=7&class_id={school['class']['id']}")
    rows = {r["name"]: r for r in d["students"]}
    k, i = rows["Айгерим"], rows["Бекзат"]
    assert k["activity"]["site_seconds"] == 3600 and k["activity"]["active_days"] == 1 and k["activity"]["answers"] > 0
    assert k["success"]["accuracy"] == 1.0 and k["grades"]["success"] == "good"
    assert k["speed"]["avg_seconds"] == 2 and k["speed"]["fast_share"] == 1.0 and k["grades"]["speed"] == "bad"
    assert k["trust"]["runs"] >= 1 and k["trust"]["away_runs"] == 1
    assert i["activity"]["answers"] == 0 and i["grades"] == {"activity": "bad", "success": "none", "speed": "none", "trust": "none"}
    assert teacher.ok("GET", "/api/state/table?days=30")["days"] == 30
    assert teacher.get("/api/state/table?days=5").status_code == 422
    assert kid.get("/api/state/table").status_code == 403
