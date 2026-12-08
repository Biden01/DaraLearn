"""Пікірлер учителей: окошко молчит после отзыва, пустой отзыв не принимается, админка видит, фильтрует и разбирает."""
from app.modules.library.models import Feedback
from tests.conftest import register, uid


def test_teacher_leaves_feedback_and_admin_triages(school, admin, db):
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    db.query(Feedback).filter(Feedback.user_id == tid).delete()
    db.commit()

    assert t.ok("GET", "/api/library/feedback/state")["can_prompt"] is True
    assert t.post("/api/library/feedback", json={}).status_code == 422  # ни оценки, ни текста
    assert t.post("/api/library/feedback", json={"text": "   "}).status_code == 422
    assert t.post("/api/library/feedback", json={"rating": 6}).status_code == 422

    word = f"керемет-{uid()}"
    t.ok("POST", "/api/library/feedback", 201, json={"rating": 5, "text": f"  {word}  ", "page": "#/ai", "feature": "ai"})
    t.ok("POST", "/api/library/feedback", 201, json={"rating": 2, "source": "menu"})
    st = t.ok("GET", "/api/library/feedback/state")
    assert st["can_prompt"] is False and st["last_at"]  # после отзыва окошко месяц не всплывает

    # учитель не видит админку
    assert t.get("/api/library/admin/feedback").status_code == 403
    assert t.get("/api/library/admin/feedback/summary").status_code == 403

    s = admin.ok("GET", "/api/library/admin/feedback/summary")
    assert s["new"] >= 2 and s["rated"] >= 2 and s["stars"]["5"] >= 1 and s["avg"] is not None

    r = admin.ok("GET", f"/api/library/admin/feedback?q={word}")
    assert r["total"] == 1
    item = r["items"][0]
    assert item["text"] == word and item["rating"] == 5 and item["feature"] == "ai" and item["status"] == "new"
    assert item["user"]["id"] == tid and item["user"]["name"] == "Учитель"

    mine = admin.ok("GET", "/api/library/admin/feedback?q=Учитель&rating=2&limit=100")
    assert any(x["user"]["id"] == tid and x["source"] == "menu" for x in mine["items"])
    assert all(x["text"] for x in admin.ok("GET", "/api/library/admin/feedback?text_only=true&limit=100")["items"])

    p = admin.ok("PATCH", f"/api/library/admin/feedback/{item['id']}", json={"status": "read", "admin_note": " ескердік "})
    assert p["status"] == "read" and p["admin_note"] == "ескердік"
    admin.ok("PATCH", f"/api/library/admin/feedback/{item['id']}", json={"status": "archived"})
    assert admin.ok("GET", f"/api/library/admin/feedback?q={word}&status=active")["total"] == 0
    assert admin.ok("GET", f"/api/library/admin/feedback?q={word}&status=archived")["total"] == 1
    assert admin.patch(f"/api/library/admin/feedback/{item['id']}", json={"status": "spam"}).status_code == 422

    admin.ok("POST", "/api/library/admin/feedback/read-all")
    assert admin.ok("GET", "/api/library/admin/feedback/summary")["new"] == 0

    admin.ok("DELETE", f"/api/library/admin/feedback/{item['id']}", 204)
    assert admin.ok("GET", f"/api/library/admin/feedback?q={word}")["total"] == 0
    assert admin.delete(f"/api/library/admin/feedback/{item['id']}").status_code == 404


def test_feedback_daily_limit_and_students(school, db):
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    db.query(Feedback).filter(Feedback.user_id == tid).delete()
    db.commit()
    for _ in range(10):
        t.ok("POST", "/api/library/feedback", 201, json={"rating": 4})
    assert t.post("/api/library/feedback", json={"rating": 4}).status_code == 429
    assert register().post("/api/library/feedback", json={"rating": 5}).status_code == 403  # ученикам окошко не нужно
