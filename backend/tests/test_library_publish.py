"""Материалы учителей в каталоге: заявка учителя → модерация → карточка «Автор: …» → бонус автору за читателей."""
import pytest

from app.core.config import settings
from tests.test_library_ai import BODY, ai  # noqa: F401  (фикстура ИИ)


@pytest.fixture(autouse=True)
def _files(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))
    return tmp_path


def test_publish_moderate_catalog_and_author_bonus(school, ai, admin, _files, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "library_author_bonus", 2)
    t, cur = school["teacher"], school["curator"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    m = t.ok("POST", "/api/library/ai/generate/test", 201, json={**BODY, "subject": "math", "grade": "5"})
    assert m["publication"] is None

    # без согласия учителя ничего не публикуется; чужой материал отправить нельзя
    assert cur.post(f"/api/library/ai/materials/{m['id']}/publish").status_code == 404
    pub = t.ok("POST", f"/api/library/ai/materials/{m['id']}/publish", 201)
    assert pub["status"] == "pending" and pub["card_id"] is None
    assert t.post(f"/api/library/ai/materials/{m['id']}/publish").status_code == 409
    assert t.get("/api/library/admin/publications").status_code == 403

    # правки после отправки в заявку не попадают — модератор видит снимок
    t.ok("PUT", f"/api/library/ai/materials/{m['id']}", json={"content": {**m["content"], "title": "Изменено"}})
    queue = admin.ok("GET", "/api/library/admin/publications", params={"q": m["title"]})
    item = next(x for x in queue["items"] if x["material_id"] == m["id"])
    assert item["author"]["id"] == tid and queue["counts"]["pending"] >= 1
    full = admin.ok("GET", f"/api/library/admin/publications/{item['id']}")
    assert full["content"]["title"] != "Изменено" and len(full["content"]["questions"]) == 2
    assert admin.ok("GET", "/api/library/admin/stats")["publications_pending"] >= 1

    # отклонить с причиной → учитель видит причину и может отправить снова
    admin.ok("POST", f"/api/library/admin/publications/{item['id']}/reject", json={"reason": "Нужна тема точнее"})
    mm = t.ok("GET", f"/api/library/ai/materials/{m['id']}")
    assert mm["publication"]["status"] == "rejected" and mm["publication"]["reason"] == "Нужна тема точнее"
    t.ok("POST", f"/api/library/ai/materials/{m['id']}/publish", 201)

    # одобрить → карточка каталога с автором, предметом, классом и Word-файлом
    done = admin.ok("POST", f"/api/library/admin/publications/{item['id']}/approve", json={"subject": "math"})
    cid = done["card_id"]
    assert done["status"] == "approved" and cid
    card = cur.ok("GET", f"/api/library/cards/{cid}")
    assert card["author"]["id"] == tid and card["grade"] == 5 and card["subjects"] == ["math"]
    assert card["ai"]["kind"] == "test" and card["file"].endswith(".docx")
    assert (_files / card["file"].lstrip("/")).stat().st_size > 0
    guest = admin.get(f"/api/library/cards/{cid}/preview").json()
    assert guest["author"]["id"] == tid and "ai" not in guest and "file" not in guest
    assert cid in [c["id"] for c in cur.ok("GET", "/api/library/cards", params={"q": card["name"], "limit": 60})["items"]]

    # бонус автору: один раз за каждого нового читателя; свои открытия и админ — без бонуса
    cur.ok("GET", f"/api/library/cards/{cid}")  # повторное открытие — без второго бонуса
    t.ok("GET", f"/api/library/cards/{cid}")
    admin.ok("GET", f"/api/library/cards/{cid}")
    p = t.ok("GET", f"/api/library/ai/materials/{m['id']}")["publication"]
    assert p["status"] == "approved" and p["viewers"] == 1 and p["earned"] == 2

    # учитель убирает материал из каталога
    assert t.delete(f"/api/library/ai/materials/{m['id']}/publish").status_code == 204
    assert cur.get(f"/api/library/cards/{cid}").status_code == 404
    assert t.ok("GET", f"/api/library/ai/materials/{m['id']}")["publication"] is None


def test_rate_generation_goes_to_feedback_and_admin(school, ai, admin):  # noqa: F811
    t, cur = school["teacher"], school["curator"]
    m = t.ok("POST", "/api/library/ai/generate/lesson_plan", 201, json=BODY)
    assert m["rating"] is None
    assert cur.post(f"/api/library/ai/materials/{m['id']}/rate", json={"rating": 3}).status_code == 404
    r = t.ok("POST", f"/api/library/ai/materials/{m['id']}/rate",
             json={"rating": 2, "issues": ["errors", "language", "bogus"], "text": "Цели не по программе"})
    assert r["rating"] == 2 and r["issues"] == ["errors", "language"]
    # переоценка обновляет ту же запись пікір, а не создаёт новую
    t.ok("POST", f"/api/library/ai/materials/{m['id']}/rate", json={"rating": 3, "issues": ["errors"], "text": "Цели не по программе"})
    assert t.ok("GET", f"/api/library/ai/materials/{m['id']}")["rating"]["rating"] == 3
    fb = admin.ok("GET", "/api/library/admin/feedback", params={"q": "Цели не по программе", "limit": 50})
    mine = [x for x in fb["items"] if (x.get("page") or "") == f"#/aimat/{m['id']}"]
    assert len(mine) == 1 and mine[0]["rating"] == 3 and "ошибки в содержании" in mine[0]["text"]
    s = admin.ok("GET", "/api/library/admin/ai/usage", params={"days": 0, "limit": 1})["summary"]
    assert s["rated"] >= 1 and any(k["kind"] == "lesson_plan" for k in s["by_kind"]) and "errors" in dict(s["issues"])
    tid = t.ok("GET", "/api/auth/me")["id"]
    assert admin.ok("GET", "/api/library/admin/ai/materials", params={"user_id": tid})["items"][0]["rating"] == 3
    # пятёрка — без причин
    assert t.ok("POST", f"/api/library/ai/materials/{m['id']}/rate", json={"rating": 5, "issues": ["errors"]})["issues"] == []
