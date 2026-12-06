"""БЖБ/ТЖБ онлайн: ссылка → ученик пишет ответы (без ключа) → учитель отмечает дескрипторы → ученик видит балл."""
from tests.conftest import client, register
from tests.test_library_ai import BODY, ai  # noqa: F401  (фикстура подменяет ИИ)


def test_sor_online_flow(school, ai):  # noqa: F811
    t, cid, ccode = school["teacher"], school["class"]["id"], school["class"]["code"]
    m = t.ok("POST", "/api/library/ai/generate/sor", 201, json=BODY)
    plan = t.ok("POST", "/api/library/ai/generate/lesson_plan", 201, json=BODY)
    assert t.post(f"/api/library/sor/{plan['id']}/links", json={}).status_code == 400  # не БЖБ
    assert school["curator"].post(f"/api/library/sor/{m['id']}/links", json={}).status_code == 404  # чужой

    link = t.ok("POST", f"/api/library/sor/{m['id']}/links", 201, json={"class_id": cid, "days": 3})
    assert link["group_name"] == school["class"]["name"] and link["active"]

    guest = client()
    view = guest.ok("GET", f"/api/library/sor/go/{link['code']}")
    assert view["tasks"][0]["points"] == 3 and "descriptors" not in view["tasks"][0] and "answer" not in view["tasks"][0]
    assert guest.post(f"/api/library/sor/go/{link['code']}", json={"name": "x", "answers": {}}).status_code == 422
    tok = guest.ok("POST", f"/api/library/sor/go/{link['code']}", 201, json={"name": "Гость", "answers": {"1": "2/3", "9": "лишнее"}})["token"]
    r = guest.ok("GET", f"/api/library/sor/go/{link['code']}/result/{tok}")
    assert r["graded"] is False and r["answers"] == {"1": "2/3"} and "tasks" not in r

    kid = register(code=ccode, name="Әлия")
    assert kid.ok("GET", f"/api/library/sor/go/{link['code']}")["me"]["name"] == "Әлия"
    kid.ok("POST", f"/api/library/sor/go/{link['code']}", 201, json={"answers": {"1": "1"}})
    kid.ok("POST", f"/api/library/sor/go/{link['code']}", 201, json={"answers": {"1": "2/3"}})  # заменяет непроверенную

    ov = t.ok("GET", f"/api/library/sor/{m['id']}")
    assert len(ov["answers"]) == 2 and ov["links"][0]["answers"] == 2
    gid = next(a["id"] for a in ov["answers"] if a["name"] == "Гость")
    g = t.ok("PUT", f"/api/library/sor/answers/{gid}", json={"marks": {"1": [1, 7]}, "comment": "Жақсы"})
    assert g["points"] == 2 and g["max"] == 3 and g["marks"] == {"1": [1]}
    r = guest.ok("GET", f"/api/library/sor/go/{link['code']}/result/{tok}")
    assert r["graded"] and r["points"] == 2 and r["tasks"][0]["descriptors"][1]["ok"] is True and r["comment"] == "Жақсы"
    assert school["curator"].get(f"/api/library/sor/answers/{gid}").status_code == 404

    t.ok("POST", f"/api/library/sor/links/{link['id']}/close")
    assert guest.post(f"/api/library/sor/go/{link['code']}", json={"name": "Поздно", "answers": {}}).status_code == 410
