"""Тариф DaraUstaz: подписка через менеджера (WhatsApp), кредиты ИИ (месячные сгорают), бесплатные открытия."""
from datetime import date

import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.modules.library import access
from app.modules.library.models import Card
from app.modules.school.models import User
from tests.conftest import uid


@pytest.fixture
def paywall(monkeypatch):
    monkeypatch.setattr(settings, "library_paywall", True)
    monkeypatch.setattr(settings, "library_free_views", 2)


def _me(c):
    return c.ok("GET", "/api/library/billing/me")


def test_subscription_via_manager(school, admin, monkeypatch):
    """Онлайн-оплаты нет: учитель пишет менеджеру в WhatsApp, менеджер начисляет в админке."""
    monkeypatch.setattr(settings, "whatsapp_phone", "77001234567")
    t = school["teacher"]
    me = _me(t)
    assert me["credits"] == {"month": 0, "extra": 30, "total": 30} and not me["subscription"]["active"]
    assert [p["amount"] for p in me["prices"]["subscription"]] == [2990, 8522, 16146, 28704]
    assert me["whatsapp"] == "77001234567" and "kaspi" not in me
    assert t.post("/api/library/billing/payments", json={"months": 1}).status_code in (404, 405)  # Kaspi-потока больше нет
    assert admin.get("/api/library/billing/admin/payments").status_code in (404, 405)

    tid = t.ok("GET", "/api/auth/me")["id"]
    assert t.post("/api/library/billing/admin/grant", json={"user_id": tid, "months": 3}).status_code == 403
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": tid, "months": 3, "note": "оплата через менеджера"})
    me = _me(t)
    assert me["subscription"]["active"] and me["subscription"]["end_date"] == access.add_months(access.today(), 3).isoformat()
    assert me["credits"] == {"month": 300, "extra": 30, "total": 330}
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": tid, "credits": 100})
    assert _me(t)["credits"]["extra"] == 130


def test_spend_refund_and_402(school, db, paywall):
    t = school["teacher"]
    user = db.get(User, t.ok("GET", "/api/auth/me")["id"])
    assert access.balance(db, user)["total"] == 30
    assert access.spend(db, user, "presentation", f"p{uid()}")["charged"] == 15
    ref = f"t{uid()}"
    access.spend(db, user, "presentation", ref)
    assert access.balance(db, user)["total"] == 0
    with pytest.raises(HTTPException) as e:
        access.spend(db, user, "chat", f"c{uid()}")
    assert e.value.status_code == 402 and e.value.detail["code"] == "no_credits"
    access.refund(db, user, ref)
    access.refund(db, user, ref)  # повтор не начисляет дважды
    assert access.balance(db, user)["total"] == 15


def test_month_credits_expire(school, db, admin, paywall, monkeypatch):
    t = school["teacher"]
    uid_ = t.ok("GET", "/api/auth/me")["id"]
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": uid_, "months": 3})
    user = db.get(User, uid_)
    assert access.balance(db, user) == {"month": 300, "extra": 30, "total": 330}
    access.spend(db, user, "lesson_plan", f"l{uid()}")  # списывается из месячных
    assert access.balance(db, user)["month"] == 295
    nxt = access.add_months(access.today(), 1)
    monkeypatch.setattr(access, "today", lambda: nxt)
    assert access.balance(db, user) == {"month": 300, "extra": 30, "total": 330}  # остаток сгорел, новые 300


def test_free_views_limit(school, db, paywall):
    t = school["teacher"]
    cards = []
    for _ in range(3):
        c = Card(name=f"Материал {uid()}")
        db.add(c)
        db.flush()
        cards.append(c.id)
    db.commit()
    assert t.ok("GET", f"/api/library/cards/{cards[0]}")["access"] == {"allowed": True, "limited": True, "used": 1, "limit": 2}
    t.ok("GET", f"/api/library/cards/{cards[0]}")  # повтор того же — бесплатно
    t.ok("GET", f"/api/library/cards/{cards[1]}")
    r = t.get(f"/api/library/cards/{cards[2]}")
    assert r.status_code == 402 and r.json()["detail"]["code"] == "views_limit"
    assert _me(t)["views"]["used"] == 2


def test_no_limits_without_paywall(school, db):
    t = school["teacher"]
    for _ in range(12):
        c = Card(name=f"Материал {uid()}")
        db.add(c)
        db.commit()
        assert t.get(f"/api/library/cards/{c.id}").status_code == 200


def test_public_plans(school):
    from tests.conftest import client
    d = client().ok("GET", "/api/library/billing/plans")
    assert d["price_month"] > 0 and d["subscription"][0]["months"] == 1 and d["costs"]["lesson_plan"] > 0
    assert d["teachers"] >= 1 and "whatsapp" in d and len(d["packs"]) == 3


def test_manager_crm_card_payment_and_revoke(school, admin):
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    assert admin.post("/api/library/billing/admin/grant", json={"user_id": tid}).status_code == 422  # пусто
    before = admin.ok("GET", "/api/library/admin/stats")["revenue_month"]
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": tid, "months": 1, "paid": 2990, "method": "kaspi"})
    admin.ok("POST", "/api/library/billing/admin/grant", json={"user_id": tid, "credits": 100, "paid": 5000, "method": "free"})
    assert admin.ok("GET", "/api/library/admin/stats")["revenue_month"] == before + 2990  # «бесплатно» — без выручки
    card = admin.ok("GET", f"/api/library/admin/users/{tid}")
    assert card["subscribed"] and card["paid_total"] == 2990 and card["credits"]["extra"] == 130
    assert [h["action"] for h in card["history"]] == ["grant", "grant"] and card["history"][1]["method"] == "kaspi"
    assert t.get(f"/api/library/admin/users/{tid}").status_code == 403
    admin.ok("POST", "/api/library/billing/admin/revoke", json={"user_id": tid, "note": "ошибка"})
    card = admin.ok("GET", f"/api/library/admin/users/{tid}")
    assert not card["subscribed"] and card["history"][0]["action"] == "revoke"
    assert admin.post("/api/library/billing/admin/revoke", json={"user_id": tid}).status_code == 404
