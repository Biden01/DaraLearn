from tests.conftest import register


def test_dev_board_roundtrip(admin):
    assert register().get("/api/dev/board").status_code == 403
    t = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Доска", "assignee": "daul", "points": 3, "column": "todo"})
    assert admin.post("/api/dev/tasks", json={"title": "x", "assignee": "bob"}).status_code == 422
    admin.ok("PATCH", f"/api/dev/tasks/{t['id']}", json={"column": "done", "position": 0.5})
    board = admin.ok("GET", "/api/dev/board")
    assert board["team"] == ["era", "daul", "ali", "gala"]
    assert any(x["id"] == t["id"] and x["column"] == "done" for x in board["tasks"])
    closed = admin.ok("POST", "/api/dev/sprint/close")
    assert closed["closed"] >= 1 and closed["sprint"] == board["sprint"]
    assert all(x["id"] != t["id"] for x in admin.ok("GET", "/api/dev/board")["tasks"])
    assert admin.ok("GET", "/api/dev/sprints")[0]["sprint"] == closed["sprint"]
    keep = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Удалить"})
    admin.ok("DELETE", f"/api/dev/tasks/{keep['id']}", 204)


def test_board_stamp_changes(admin):
    s0 = admin.ok("GET", "/api/dev/board/stamp")["stamp"]
    assert admin.ok("GET", "/api/dev/board")["stamp"] == s0
    assert admin.ok("GET", "/api/dev/board/stamp")["stamp"] == s0  # без изменений — тот же
    t = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Live"})
    s1 = admin.ok("GET", "/api/dev/board/stamp")["stamp"]
    assert s1 != s0
    admin.ok("PATCH", f"/api/dev/tasks/{t['id']}", json={"column": "doing"})
    s2 = admin.ok("GET", "/api/dev/board/stamp")["stamp"]
    assert s2 != s1
    admin.ok("DELETE", f"/api/dev/tasks/{t['id']}", 204)
    assert admin.ok("GET", "/api/dev/board/stamp")["stamp"] not in (s1, s2)


def team_member(login: str = "gala"):
    """Админ с логином из команды доски (как создаёт scripts/create_dev_admins.py)."""
    from sqlalchemy import select

    from app.core.db import SessionLocal
    from app.core.security import hash_password
    from app.modules.school.models import User
    from tests.conftest import client
    with SessionLocal() as s:
        if not s.scalar(select(User).where(User.login == login)):
            s.add(User(login=login, name=login.capitalize(), role="admin", password_hash=hash_password("secret123"), lang="ru"))
            s.commit()
    c = client()
    c.ok("POST", "/api/auth/login", json={"login": login, "password": "secret123"})
    return c


def test_burndown_counts_done_points(admin):
    before = admin.ok("GET", "/api/dev/burndown")
    a = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Бёрн A", "points": 5, "column": "todo"})
    b = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Бёрн B", "points": 3, "column": "doing"})
    admin.ok("POST", "/api/dev/tasks", 201, json={"title": "В бэклоге", "points": 8})  # не входит в объём спринта
    bd = admin.ok("GET", "/api/dev/burndown")
    assert bd["scope"] == before["scope"] + 8 and bd["days"][-1]["remaining"] == before["days"][-1]["remaining"] + 8
    admin.ok("PATCH", f"/api/dev/tasks/{a['id']}", json={"column": "done"})
    assert admin.ok("GET", "/api/dev/burndown")["days"][-1]["remaining"] == before["days"][-1]["remaining"] + 3
    admin.ok("PATCH", f"/api/dev/tasks/{a['id']}", json={"column": "review"})  # вернули из «Готово» — снова не сгорело
    assert admin.ok("GET", "/api/dev/burndown")["days"][-1]["remaining"] == before["days"][-1]["remaining"] + 8
    assert bd["length"] >= 1 and bd["days"][0]["day"] == bd["start"]
    for t in (a, b):
        admin.ok("DELETE", f"/api/dev/tasks/{t['id']}", 204)


def test_sprint_close_velocity_and_retro(admin):
    t = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Велосити", "points": 8, "column": "done"})
    closed = admin.ok("POST", "/api/dev/sprint/close")
    sp = admin.ok("GET", "/api/dev/sprints")[0]
    assert sp["sprint"] == closed["sprint"] and sp["points"] >= 8 and sp["closed_at"] and not sp["has_retro"]
    n = closed["sprint"]
    assert admin.ok("GET", f"/api/dev/sprints/{n}/retro")["good"] == ""
    admin.ok("PUT", f"/api/dev/sprints/{n}/retro", json={"good": " Быстро ", "improve": "Тесты", "actions": "CI"})
    r = admin.ok("GET", f"/api/dev/sprints/{n}/retro")
    assert (r["good"], r["improve"], r["actions"]) == ("Быстро", "Тесты", "CI")
    assert admin.ok("GET", "/api/dev/sprints")[0]["has_retro"]
    assert admin.put(f"/api/dev/sprints/{n + 1}/retro", json={"good": "x"}).status_code == 404  # текущий ещё не закрыт
    # новый спринт начинается с закрытия прошлого: на доске больше нет закрытой карточки
    assert all(x["id"] != t["id"] for x in admin.ok("GET", "/api/dev/board")["tasks"])


def test_standup_own_entry_today(admin):
    assert admin.put("/api/dev/standup", json={"today": "x"}).status_code == 403  # admin@test.kz не в команде
    g = team_member("gala")
    day = g.ok("GET", "/api/dev/standup")
    assert day["me"] == "gala" and day["day"] == day["today"]
    g.ok("PUT", "/api/dev/standup", json={"yesterday": "Доска", "today": " Burndown ", "blockers": ""})
    g.ok("PUT", "/api/dev/standup", json={"yesterday": "Доска", "today": "Burndown и ретро", "blockers": "Нет макета"})
    entries = [e for e in admin.ok("GET", "/api/dev/standup")["entries"] if e["member"] == "gala"]
    assert len(entries) == 1 and entries[0]["today"] == "Burndown и ретро" and entries[0]["blockers"] == "Нет макета"
    assert admin.ok("GET", "/api/dev/standup?day=2020-01-01")["entries"] == []
    assert admin.get("/api/dev/standup?day=не-дата").status_code == 422


def test_weekly_check_flow(admin, monkeypatch):
    """Галочка: исполнитель отправляет, сервер проверяет (GitHub и ИИ подменены), команда подтверждает ручные."""
    from app.modules.dev import verify
    gala, era = team_member("gala"), team_member("era")
    t = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Фильтр", "assignee": "gala", "column": "todo",
                                                     "week": "2026-12-23"})
    assert t["week"] == "2026-12-21" and t["check_state"] == ""  # неделя приводится к понедельнику
    board = gala.ok("GET", "/api/dev/board")
    assert board["me"] == "gala" and board["this_week"]
    assert era.post(f"/api/dev/tasks/{t['id']}/claim", json={}).status_code == 403  # чужая задача

    # нет коммита с тегом — ✗ с причиной
    monkeypatch.setattr(verify, "find_commits", lambda *a: verify.Evidence())
    gala.ok("POST", f"/api/dev/tasks/{t['id']}/claim", json={"evidence": "сделала"})
    x = next(x for x in gala.ok("GET", "/api/dev/board")["tasks"] if x["id"] == t["id"])
    assert x["check_state"] == "failed" and f"dev-{t['id']}" in x["check_note"]

    # коммит есть, CI зелёный, ИИ подтвердил — ✓ и карточка в «Готово»
    commit = verify.Commit(sha="abc1234", message=f"[dev-{t['id']}] фильтр", ci="success", patch="+code")
    monkeypatch.setattr(verify, "find_commits", lambda *a: verify.Evidence(commits=[commit]))
    monkeypatch.setattr(verify, "ask_ai", lambda *a: (True, "Фильтр есть в коде"))
    gala.ok("POST", f"/api/dev/tasks/{t['id']}/uncheck")
    gala.ok("POST", f"/api/dev/tasks/{t['id']}/claim", json={"evidence": "коммит abc1234"})
    x = next(x for x in gala.ok("GET", "/api/dev/board")["tasks"] if x["id"] == t["id"])
    assert x["check_state"] == "done" and x["column"] == "done" and x["checked_at"]
    assert gala.post(f"/api/dev/tasks/{t['id']}/claim", json={}).status_code == 409

    # CI упал — ✗
    monkeypatch.setattr(verify, "find_commits", lambda *a: verify.Evidence(
        commits=[verify.Commit(sha="bad0000", message="m", ci="failure")]))
    t2 = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Тесты", "assignee": "gala"})
    gala.ok("POST", f"/api/dev/tasks/{t2['id']}/claim", json={})
    x = next(x for x in gala.ok("GET", "/api/dev/board")["tasks"] if x["id"] == t2["id"])
    assert x["check_state"] == "failed" and "CI" in x["check_note"]

    # дизайн без коммитов: без ссылки — ✗, со ссылкой — ждёт подтверждения другого участника
    monkeypatch.setattr(verify, "find_commits", lambda *a: verify.Evidence())
    d = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Макет", "assignee": "gala", "label": "design"})
    gala.ok("POST", f"/api/dev/tasks/{d['id']}/claim", json={"evidence": "нарисовала"})
    assert next(x for x in gala.ok("GET", "/api/dev/board")["tasks"] if x["id"] == d["id"])["check_state"] == "failed"
    gala.ok("POST", f"/api/dev/tasks/{d['id']}/uncheck")
    gala.ok("POST", f"/api/dev/tasks/{d['id']}/claim", json={"evidence": "https://figma.com/file/x"})
    assert next(x for x in gala.ok("GET", "/api/dev/board")["tasks"] if x["id"] == d["id"])["check_state"] == "manual"
    assert gala.post(f"/api/dev/tasks/{d['id']}/review", json={"ok": True}).status_code == 403  # сам себе нельзя
    assert era.post(f"/api/dev/tasks/{t2['id']}/review", json={"ok": True}).status_code == 409  # ✗ руками не перебить
    r = era.ok("POST", f"/api/dev/tasks/{d['id']}/review", json={"ok": True, "note": "макет ок"})
    assert r["check_state"] == "done" and r["check_note"] == "era: макет ок"
    for x in (t, t2, d):
        admin.ok("DELETE", f"/api/dev/tasks/{x['id']}", 204)


def test_tag_regex():
    from app.modules.dev.verify import tag_re
    rx = tag_re(58)
    assert rx.search("[dev-58] фильтр") and rx.search("fix (DEV-58)")
    assert not rx.search("[dev-580]") and not rx.search("dev-5") and not rx.search("prev-dev-58")


def test_assignee_locked_except_lead(admin):
    """Исполнителя назначенной карточки меняет только daul; свободную карточку может взять любой."""
    gala, daul = team_member("gala"), team_member("daul")
    t = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Чужая", "assignee": "era"})
    assert gala.patch(f"/api/dev/tasks/{t['id']}", json={"assignee": "gala"}).status_code == 403
    assert admin.patch(f"/api/dev/tasks/{t['id']}", json={"assignee": ""}).status_code == 403  # и снять нельзя
    gala.ok("PATCH", f"/api/dev/tasks/{t['id']}", json={"assignee": "era", "column": "doing"})  # тот же — можно
    daul.ok("PATCH", f"/api/dev/tasks/{t['id']}", json={"assignee": "gala"})
    free = admin.ok("POST", "/api/dev/tasks", 201, json={"title": "Свободная"})
    assert gala.ok("PATCH", f"/api/dev/tasks/{free['id']}", json={"assignee": "gala"})["assignee"] == "gala"
    for x in (t, free):
        admin.ok("DELETE", f"/api/dev/tasks/{x['id']}", 204)
