"""Тест из библиотеки → классу: ссылка привязана к классу, вошедший ученик класса записывается на себя."""
from tests.conftest import client, register
from tests.test_library import QUIZ


def test_library_test_assigned_to_class(school):
    t, cid, code = school["teacher"], school["class"]["id"], school["class"]["code"]
    made = t.ok("POST", "/api/library/tests", 201, json=QUIZ)
    q = made["questions"]
    right = {str(x["id"]): next(a["id"] for a in x["answers"] if a["correct"]) for x in q}

    link = t.ok("POST", f"/api/library/tests/{made['id']}/links", 201, json={"class_id": cid})
    assert link["class_id"] == cid and link["group_name"]  # по умолчанию — имя класса
    assert school["curator"].post(f"/api/library/tests/{made['id']}/links", json={"class_id": 999999}).status_code == 404

    kid = register(code=code, name="Әлия")
    shown = kid.ok("GET", f"/api/library/tests/go/{link['code']}")
    assert shown["me"] == {"name": "Әлия"}  # вошедший ученик класса — без ввода имени
    kid.ok("POST", f"/api/library/tests/go/{link['code']}", json={"name": "кто-то", "answers": right})

    guest = client()  # без аккаунта — как раньше, по имени
    assert guest.ok("GET", f"/api/library/tests/go/{link['code']}")["me"] is None
    guest.ok("POST", f"/api/library/tests/go/{link['code']}", json={"name": "Гость", "answers": {}})
    stranger = register(name="Чужой")  # не из класса — тоже как гость
    assert stranger.ok("GET", f"/api/library/tests/go/{link['code']}")["me"] is None

    ct = t.ok("GET", f"/api/library/tests/classes/{cid}")
    row = ct["links"][0]
    assert row["test"]["id"] == made["id"] and row["results"] == 2 and row["done"] == 1 and row["avg"] == 50
    kid_id = kid.ok("GET", "/api/auth/me")["id"]
    assert {"id": kid_id, "name": "Әлия", "percent": 100} in row["by_student"]

    mine = t.ok("GET", f"/api/library/tests/students/{kid_id}")
    assert mine[0]["percent"] == 100 and mine[0]["test"]["title"] == QUIZ["title"]
    assert register(name="Другой").get(f"/api/library/tests/classes/{cid}").status_code == 403
