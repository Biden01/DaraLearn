"""Обзвон: очередь выдаёт номер и закрепляет его, итог звонка ставит перезвон, купившие уходят из очереди."""
from datetime import datetime, timedelta, timezone
import random

from app.modules.library.models import CrmLead
from app.modules.school.models import User
from tests.conftest import register, uid


def _phone():
    return "7" + "".join(random.choice("0123456789") for _ in range(10))


def test_call_queue(school, admin, db):
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    u = db.get(User, tid)
    u.phone = _phone()
    db.commit()
    assert t.post("/api/library/admin/crm/next").status_code == 403

    for _ in range(100):  # в общей тестовой базе могут быть чужие перезвоны — закрываем их, пока не дойдём до нашего
        lead = admin.ok("POST", "/api/library/admin/crm/next")
        assert admin.ok("POST", "/api/library/admin/crm/next")["user"]["id"] == lead["user"]["id"]  # закреплён за мной
        if lead["user"]["id"] == tid:
            break
        admin.ok("POST", f"/api/library/admin/crm/lead/{lead['user']['id']}/call", json={"outcome": "wrong"})
    assert lead["user"]["id"] == tid and lead["status"] == "new"
    assert lead["user"]["created_at"]  # дата регистрации для менеджера

    when = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    r = admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "callback", "note": "сабақта", "callback_at": when})
    assert r["status"] == "callback" and r["calls"] == 1 and r["log"][0]["note"] == "сабақта"
    assert admin.ok("GET", "/api/library/admin/crm/leads?state=callback&q=" + u.phone)["total"] == 1
    assert admin.ok("GET", "/api/library/admin/crm/leads?state=due&q=" + u.phone)["total"] == 0  # ещё не время

    r = admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "no_answer"})
    assert r["next_call_at"] and r["calls"] == 2  # по умолчанию перезвон через 3 часа
    r = admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "wa"})
    assert r["status"] == "wa" and r["next_call_at"]  # написали в WhatsApp — завтра проверить ответ
    admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "bought"})
    assert admin.ok("GET", f"/api/library/admin/crm/lead/{tid}")["next_call_at"] is None
    s = admin.ok("GET", "/api/library/admin/crm/stats")
    assert s["bought_today"] >= 1 and s["my_calls_today"] >= 4
    assert admin.post(f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "maybe"}).status_code == 422


def test_skip_overdue_lead_moves_it_out_of_due_queue(school, admin, db):
    """Просроченный (overdue) лид, уже бывавший в звонках: «Пропустить» не должен тут же
    возвращать его же следующим — next_call_at должен сдвинуться в будущее."""
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    u = db.get(User, tid)
    u.phone = _phone()
    db.commit()
    # уже звонили раньше, итог просрочен (next_call_at в прошлом) — похоже на карточку из скриншота
    admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/call", json={"outcome": "no_answer"})
    lead = db.get(CrmLead, tid)
    lead.next_call_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db.commit()

    opened = admin.ok("GET", f"/api/library/admin/crm/lead/{tid}")  # открыли вручную (поиск/таблица due)
    assert opened["status"] == "no_answer"
    admin.ok("POST", f"/api/library/admin/crm/lead/{tid}/release")
    after = admin.ok("GET", f"/api/library/admin/crm/lead/{tid}")
    assert after["next_call_at"] > opened["next_call_at"]  # больше не «просрочен» прямо сейчас
    assert after["status"] == "skipped"  # не путаем с реальным «не ответил» (no_answer)
    assert after["log"][0]["outcome"] == "skipped"  # видно в истории, кто и когда пропустил
    assert admin.ok("GET", "/api/library/admin/crm/leads?state=due&q=" + u.phone)["total"] == 0
    assert admin.ok("GET", "/api/library/admin/crm/leads?state=skipped&q=" + u.phone)["total"] == 1
    assert admin.ok("GET", "/api/library/admin/crm/leads?state=no_answer&q=" + u.phone)["total"] == 0


def _teacher_id(admin, db) -> int:
    """Отдельный учитель вне фикстуры school() — чтобы завести несколько независимых лидов."""
    s = admin.ok("POST", "/api/school/schools", 201, json={"name": f"Школа {uid()}", "city": "Астана"})
    inv = admin.ok("POST", f"/api/school/schools/{s['id']}/invites", 201, json={"role": "teacher"})
    t = register(code=inv["code"], name="Учитель")
    tid = t.ok("GET", "/api/auth/me")["id"]
    u = db.get(User, tid)
    u.phone = _phone()
    db.commit()
    return tid


def test_queue_prioritizes_new_over_overdue_callback(admin, db):
    """Просроченный перезвон не должен обгонять свежую, ещё ни разу не обзвоненную регистрацию в очереди."""
    admin_id = admin.ok("GET", "/api/auth/me")["id"]
    for stale in db.query(CrmLead).filter(CrmLead.locked_by == admin_id):  # хвост закреплений от прошлых тестов
        stale.locked_by = stale.locked_until = None
    db.commit()

    overdue_id = _teacher_id(admin, db)
    admin.ok("POST", f"/api/library/admin/crm/lead/{overdue_id}/call", json={"outcome": "no_answer"})
    lead = db.get(CrmLead, overdue_id)
    lead.next_call_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db.commit()

    fresh_id = _teacher_id(admin, db)  # зарегистрирован позже, ещё ни разу не звонили

    got = admin.ok("POST", "/api/library/admin/crm/next")
    assert got["user"]["id"] == fresh_id and got["status"] == "new"


def test_signups_chart_counts_today(admin, db):
    """График тіркелулер: бүгінгі күн — жаңа тіркелген мұғалімдердің саны артады."""
    today = (datetime.now(timezone.utc) + timedelta(hours=5)).date().isoformat()  # Астана = UTC+5
    before = admin.ok("GET", "/api/library/admin/crm/signups?days=7")
    assert len(before) == 7
    assert before[-1]["date"] == today  # соңғысы — бүгін
    today_before = before[-1]["count"]

    _teacher_id(admin, db)
    _teacher_id(admin, db)

    after = admin.ok("GET", "/api/library/admin/crm/signups?days=7")
    assert after[-1]["count"] == today_before + 2
    assert admin.get("/api/library/admin/crm/signups?days=3").status_code == 422  # ge=7
