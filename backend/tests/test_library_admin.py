"""Админка библиотеки: сводка, модераторы, подписки, битые материалы (с защитой от неподключённых файлов)."""
import pytest

from app.core.config import settings
from app.modules.library.models import Card, CardIssue
from tests.conftest import uid


@pytest.fixture(autouse=True)
def _files(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))
    return tmp_path


def test_moderator_rights_and_stats(school, admin):
    t, cur = school["teacher"], school["curator"]
    assert t.get("/api/library/admin/stats").status_code == 403
    cid = cur.ok("GET", "/api/auth/me")["id"]
    assert cur.patch(f"/api/library/admin/users/{cid}", json={"library_admin": True}).status_code == 403
    admin.ok("PATCH", f"/api/library/admin/users/{cid}", json={"library_admin": True})
    assert cur.ok("GET", "/api/auth/me")["library_admin"] is True  # кабинет покажет «Админку DaraUstaz»
    s = cur.ok("GET", "/api/library/admin/stats")  # модератор видит сводку
    assert {"cards", "broken_cards", "subscriptions", "grants_month", "ai_calls_30d"} <= s.keys() and "payments" not in s
    assert cur.patch(f"/api/library/admin/users/{cid}", json={"library_admin": False}).status_code == 403
    found = admin.ok("GET", "/api/library/admin/users", params={"moderators": True, "q": "Куратор"})
    assert cid in [u["id"] for u in found["items"]] and found["items"][0]["credits"]["total"] >= 0

    tid = t.ok("GET", "/api/auth/me")["id"]
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": tid, "months": 1})
    def active_ids():  # в общей тестовой базе подписок может быть много — листаем все страницы
        ids, skip = [], 0
        while True:
            page = admin.ok("GET", "/api/library/admin/subscriptions", params={"state": "active", "limit": 100, "skip": skip})
            ids += [x["user"]["id"] for x in page["items"]]
            skip += 100
            if skip >= page["total"]:
                return ids
    assert tid in active_ids()
    assert tid not in [x["user"]["id"] for x in admin.ok("GET", "/api/library/admin/subscriptions",
                                                          params={"state": "expired"})["items"]]


def test_rescan_refuses_without_files_then_finds_broken(admin, db, _files):
    good = Card(name=f"Есть {uid()}", grade=5, file_path="media/cards/ok.pdf")
    gone = Card(name=f"Пропал {uid()}", grade=5, file_path="cards/gone.pdf")
    empty = Card(name=f"Пусто {uid()}", grade=5, url="None")
    link = Card(name=f"Ссылка {uid()}", grade=5, url='<iframe src="https://docs.google.com/x">')
    db.add_all([good, gone, empty, link])
    db.commit()

    r = admin.post("/api/library/admin/materials/rescan")
    assert r.status_code == 503 and r.json()["detail"] == "library_data_not_mounted"
    (_files / "media" / "cards").mkdir(parents=True)
    (_files / "media" / "cards" / "ok.pdf").write_bytes(b"%PDF")
    res = admin.ok("POST", "/api/library/admin/materials/rescan")
    assert res["checked"] >= 4 and res["file_missing"] >= 1 and res["no_content"] >= 1
    issues = {i["card_id"]: i for i in admin.ok("GET", "/api/library/admin/materials/issues", params={"limit": 100})["items"]}
    assert issues[gone.id]["issue"] == "file_missing" and issues[empty.id]["issue"] == "no_content"
    assert good.id not in issues and link.id not in issues
    assert admin.ok("GET", "/api/library/admin/materials/stats")["broken"] >= 2

    # модератор вернул файл — карточка снова в каталоге
    (_files / "media" / "cards" / "gone.pdf").write_bytes(b"%PDF")
    assert admin.ok("POST", f"/api/library/admin/materials/issues/{gone.id}/recheck")["healthy"] is True
    assert db.get(CardIssue, gone.id) is None
    assert admin.ok("POST", f"/api/library/admin/materials/issues/{empty.id}/recheck")["healthy"] is False
