"""Тариф DaraUstaz: подписка через Kaspi, кредиты ИИ (месячные сгорают), бесплатные открытия."""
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


def test_subscription_flow_kaspi(school, admin):
    t = school["teacher"]
    me = _me(t)
    assert me["credits"] == {"month": 0, "extra": 30, "total": 30} and not me["subscription"]["active"]
    assert [p["amount"] for p in me["prices"]["subscription"]] == [2990, 8522, 16146, 28704]

    p = t.ok("POST", "/api/library/billing/payments", 201, json={"product": "subscription", "months": 3})
    assert p["reference"].startswith("UZ") and p["status"] == "pending"
    assert t.ok("POST", "/api/library/billing/payments", 201, json={"months": 3})["id"] == p["id"]  # тот же счёт
    assert t.post("/api/library/billing/payments", json={"product": "credits_100"}).status_code == 400  # сначала подписка

    t.ok("POST", f"/api/library/billing/payments/{p['id']}/claim", json={"note": "оплатил с карты жены"})
    assert school["curator"].get("/api/library/billing/admin/payments").status_code == 403
    waiting = admin.ok("GET", "/api/library/billing/admin/payments", params={"status": "awaiting_confirmation",
                                                                            "q": p["reference"]})
    assert [w["id"] for w in waiting] == [p["id"]]
    admin.ok("POST", f"/api/library/billing/admin/payments/{p['id']}/confirm")
    admin.ok("POST", f"/api/library/billing/admin/payments/{p['id']}/confirm")  # повтор безопасен

    me = _me(t)
    assert me["subscription"]["active"] and me["subscription"]["end_date"] == access.add_months(access.today(), 3).isoformat()
    assert me["credits"] == {"month": 300, "extra": 30, "total": 330}

    pack = t.ok("POST", "/api/library/billing/payments", 201, json={"product": "credits_100"})
    assert pack["amount"] == 990
    admin.ok("POST", f"/api/library/billing/admin/payments/{pack['id']}/confirm")
    assert _me(t)["credits"]["extra"] == 130


def test_reject_and_cancel(school, admin):
    t = school["teacher"]
    p = t.ok("POST", "/api/library/billing/payments", 201, json={"months": 1})
    admin.ok("POST", f"/api/library/billing/admin/payments/{p['id']}/reject", json={"note": "оплаты нет"})
    assert admin.post(f"/api/library/billing/admin/payments/{p['id']}/confirm").status_code == 400
    q = t.ok("POST", "/api/library/billing/payments", 201, json={"months": 6})
    assert t.ok("POST", f"/api/library/billing/payments/{q['id']}/cancel")["status"] == "cancelled"
    assert not _me(t)["subscription"]["active"]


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
