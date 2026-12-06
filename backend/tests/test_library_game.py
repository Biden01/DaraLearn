"""Игра на уроке: лобби → вопросы → итог; вошедший ученик класса — под своим аккаунтом, итог — в результаты класса."""
import time

from app.modules.library import game
from tests.conftest import client, register
from tests.test_library import QUIZ


def test_live_quiz_game(school):
    t, cid, ccode = school["teacher"], school["class"]["id"], school["class"]["code"]
    made = t.ok("POST", "/api/library/tests", 201, json=QUIZ)
    total = len(made["questions"])
    code = t.ok("POST", "/api/library/game", 201, json={"test_id": made["id"], "class_id": cid, "seconds": 20})["code"]
    assert school["curator"].get(f"/api/library/game/{code}/host").status_code == 403

    kid = register(code=ccode, name="Әлия")
    me = kid.ok("POST", f"/api/library/game/{code}/join", json={"name": ""})
    assert me["name"] == "Әлия"
    assert kid.ok("POST", f"/api/library/game/{code}/join", json={})["player"] == me["player"]  # повторный вход — тот же игрок
    guest = client()
    g = guest.ok("POST", f"/api/library/game/{code}/join", json={"name": "Гость"})
    assert guest.post(f"/api/library/game/{code}/join", json={"name": "гость"}).status_code == 409
    assert guest.post(f"/api/library/game/{code}/join", json={"name": "x"}).status_code == 400
    assert t.ok("GET", f"/api/library/game/{code}/host")["players"] == ["Әлия", "Гость"]

    for i in range(total):
        t.ok("POST", f"/api/library/game/{code}/next")
        h = t.ok("GET", f"/api/library/game/{code}/host")
        assert h["phase"] == "question" and "right" not in h["question"] and h["left"] > 0
        right = game.GAMES[code].questions[i]["right"]
        kid.ok("POST", f"/api/library/game/{code}/play/{me['player']}", json={"option": right})
        state = guest.ok("GET", f"/api/library/game/{code}/play/{g['player']}")
        assert state["phase"] == "question" and not state["answered"] and state["question"]["n"] == i + 1
        guest.ok("POST", f"/api/library/game/{code}/play/{g['player']}", json={"option": (right + 1) % 2})
        # ответили все — сразу правильный ответ
        h = t.ok("GET", f"/api/library/game/{code}/host")
        assert h["phase"] == "reveal" and h["question"]["right"] == right and h["answered"] == 2
        assert kid.ok("GET", f"/api/library/game/{code}/play/{me['player']}")["result"]["ok"] is True
    t.ok("POST", f"/api/library/game/{code}/next")
    fin = kid.ok("GET", f"/api/library/game/{code}/play/{me['player']}")
    assert fin["phase"] == "final" and fin["rank"] == 1 and fin["correct"] == total
    assert guest.post(f"/api/library/game/{code}/join", json={"name": "Поздно"}).status_code == 410

    ct = t.ok("GET", f"/api/library/tests/classes/{cid}")
    row = next(r for r in ct["links"] if r["test"]["id"] == made["id"])
    assert row["results"] == 2 and row["done"] == 1
    kid_id = kid.ok("GET", "/api/auth/me")["id"]
    assert {"id": kid_id, "name": "Әлия", "percent": 100} in row["by_student"]


def test_timer_and_speed_points(school, monkeypatch):
    t = school["teacher"]
    made = t.ok("POST", "/api/library/tests", 201, json=QUIZ)
    code = t.ok("POST", "/api/library/game", 201, json={"test_id": made["id"], "seconds": 10})["code"]
    p = client()
    pid = p.ok("POST", f"/api/library/game/{code}/join", json={"name": "Бота"})["player"]
    t.ok("POST", f"/api/library/game/{code}/next")
    right = game.GAMES[code].questions[0]["right"]
    p.ok("POST", f"/api/library/game/{code}/play/{pid}", json={"option": right})
    assert 900 <= game.GAMES[code].players[pid].score <= 1000  # быстро — почти максимум
    t.ok("POST", f"/api/library/game/{code}/next")
    later = game.GAMES[code].started
    monkeypatch.setattr(time, "time", lambda: later + 11)  # время вышло
    assert p.post(f"/api/library/game/{code}/play/{pid}", json={"option": 0}).status_code == 409
    assert t.ok("GET", f"/api/library/game/{code}/host")["phase"] == "reveal"
