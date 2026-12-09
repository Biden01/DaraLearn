"""Жаңалықтар: админ пишет, роли видят своё, бейдж непрочитанных гаснет после просмотра, черновики скрыты."""
from tests.conftest import register, uid


def test_news_flow(school, admin):
    t, student = school["teacher"], register()
    word = uid()
    assert student.post("/api/news", json={"title": "x"}).status_code == 403  # пишет только админ
    assert t.get("/api/news/admin").status_code == 403
    assert admin.post("/api/news", json={"title": "   "}).status_code == 422
    assert admin.post("/api/news", json={"title": "x", "audience": ["robot"]}).status_code == 422

    for c in (t, student):
        c.ok("POST", "/api/news/seen")
    assert t.ok("GET", "/api/news/unread")["count"] == 0

    a = admin.ok("POST", "/api/news", 201, json={"title": f"Для всех {word}", "body": "**жаңа** функция", "kind": "feature"})
    b = admin.ok("POST", "/api/news", 201, json={"title": f"Мұғалімдерге {word}", "audience": ["teacher", "teacher"]})
    d = admin.ok("POST", "/api/news", 201, json={"title": f"Черновик {word}", "published": False})
    assert b["audience"] == ["teacher"] and d["published_at"] is None

    titles = lambda c: [x["title"] for x in c.ok("GET", "/api/news")["items"] if word in x["title"]]  # noqa: E731
    assert set(titles(t)) == {a["title"], b["title"]}
    assert titles(student) == [a["title"]]
    assert t.ok("GET", "/api/news/unread")["count"] == 2
    assert student.ok("GET", "/api/news/unread")["count"] == 1
    feed = t.ok("GET", "/api/news")
    assert feed["unread"] == 2 and all(x["new"] for x in feed["items"] if word in x["title"])

    t.ok("POST", "/api/news/seen")
    assert t.ok("GET", "/api/news/unread")["count"] == 0

    # закрепили — сверху; опубликовали черновик — снова новое
    admin.ok("PATCH", f"/api/news/{a['id']}", json={"pinned": True})
    p = admin.ok("PATCH", f"/api/news/{d['id']}", json={"published": True, "title": f" Опубликовано {word} "})
    assert p["published_at"] and p["title"] == f"Опубликовано {word}"
    items = t.ok("GET", "/api/news")["items"]
    assert items[0]["id"] == a["id"] or items[0]["pinned"]
    assert t.ok("GET", "/api/news/unread")["count"] == 1
    assert any(x["id"] == d["id"] for x in admin.ok("GET", "/api/news/admin")["items"])

    admin.ok("DELETE", f"/api/news/{a['id']}", 204)
    assert admin.delete(f"/api/news/{a['id']}").status_code == 404
    assert a["title"] not in titles(student)
