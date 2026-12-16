"""Лист ожидания с ielts/sat/labs.daralearn.kz идёт через /api/leads с меткой source."""
from app.modules.leads.models import Lead

from tests.conftest import client, uid


def test_waitlist_lead_keeps_source_and_shows_in_admin(admin, db):
    email = f"w{uid()}@test.kz"
    r = client().ok("POST", "/api/leads", 201, json={
        "name": "Айгерим", "email": email, "phone": "+7 700 000 00 00", "role": "student",
        "message": "Цель по IELTS: 7.0\nКогда экзамен: май 2027", "source": "ielts",
    })
    lead = db.get(Lead, r["id"])
    assert lead.source == "ielts"
    rows = admin.ok("GET", "/api/admin/leads")
    assert any(row["email"] == email and row["source"] == "ielts" for row in rows)


def test_pilot_form_without_source_stays_landing(db):
    r = client().ok("POST", "/api/leads", 201, json={"name": "Учитель", "email": f"p{uid()}@test.kz", "role": "teacher"})
    assert db.get(Lead, r["id"]).source == "landing"


def test_unknown_source_is_rejected():
    client().ok("POST", "/api/leads", 422, json={"name": "X", "email": f"x{uid()}@test.kz", "source": "evil"})
