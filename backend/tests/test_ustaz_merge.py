"""Слияние с Ustaz: учителя входят по ИИН со старым Django-паролем, хеш переходит на bcrypt."""
import base64
import hashlib
import random

from app.core.security import verify_password
from app.modules.school.models import User
from tests.conftest import client


def django_hash(password: str, salt: str = "abcSALT123", iterations: int = 1000) -> str:
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${base64.b64encode(dk).decode()}"


def test_verify_django_pbkdf2():
    h = django_hash("Secret123")
    assert verify_password("Secret123", h)
    assert not verify_password("secret123", h)
    assert not verify_password("x", "pbkdf2_sha256$broken")


def test_ustaz_teacher_logs_in_by_iin(db):
    iin = "".join(random.choice("0123456789") for _ in range(12))
    user = User(name="Мұғалім", iin=iin, role="teacher", password_hash=django_hash("Secret123"))
    db.add(user)
    db.commit()

    c = client()
    assert c.post("/api/auth/login", json={"login": iin, "password": "wrong"}).status_code == 401
    me = c.ok("POST", "/api/auth/login", json={"login": iin, "password": "Secret123"})
    assert me["role"] == "teacher"

    db.refresh(user)
    assert user.password_hash.startswith("$2")  # перешёл на bcrypt
    client().ok("POST", "/api/auth/login", json={"login": iin, "password": "Secret123"})


# --- DaraUstaz: регистрация учителя, вход по телефону, соседство со схемой library ---

from sqlalchemy import text  # noqa: E402

from app.modules.school.kz import iin_checksum_ok, normalize_phone  # noqa: E402


def make_iin() -> str:
    """Случайный ИИН с верным контрольным разрядом."""
    while True:
        body = "".join(random.choice("0123456789") for _ in range(11))
        for last in "0123456789":
            if iin_checksum_ok(body + last):
                return body + last


def make_phone() -> str:
    return "+7" + "70" + "".join(random.choice("0123456789") for _ in range(8))


def test_kz_helpers():
    assert normalize_phone("+7(701)123-4567") == "+77011234567"
    assert normalize_phone("87011234567") == "+77011234567"
    assert normalize_phone("7011234567") == "+77011234567"
    assert normalize_phone("+7(701)-") is None
    assert normalize_phone("") is None
    iin = make_iin()
    assert iin_checksum_ok(iin)
    assert not iin_checksum_ok(iin[:11] + str((int(iin[11]) + 1) % 10))
    assert not iin_checksum_ok("12345")


def teacher_payload(**over):
    return {"iin": make_iin(), "phone": make_phone(), "name": "Айгүл Серікқызы",
            "password": "Secret123", "accept_terms": True, **over}


def test_register_teacher_and_login_by_phone(db):
    p = teacher_payload(phone="8 (701) " + str(random.randint(1000000, 9999999)))
    c = client()
    me = c.ok("POST", "/api/auth/register-teacher", 201, json=p)
    assert me["role"] == "teacher"
    assert c.ok("GET", "/api/auth/me")["id"] == me["id"]

    user = db.get(User, me["id"])
    assert user.iin == p["iin"] and user.phone.startswith("+7") and len(user.phone) == 12
    assert user.terms_version and user.terms_accepted_at and user.terms_accepted_ip

    # вход по телефону в любой записи и по ИИН
    client().ok("POST", "/api/auth/login", json={"login": user.phone[2:], "password": "Secret123"})
    client().ok("POST", "/api/auth/login", json={"login": p["iin"], "password": "Secret123"})

    # повтор ИИН и телефона
    assert client().post("/api/auth/register-teacher", json={**p, "phone": make_phone()}).json()["detail"] == "iin_taken"
    assert client().post("/api/auth/register-teacher",
                         json={**teacher_payload(), "phone": user.phone}).json()["detail"] == "phone_taken"


def test_register_teacher_validation():
    def err(**over):
        r = client().post("/api/auth/register-teacher", json=teacher_payload(**over))
        assert r.status_code == 422, r.text
        return r.json()["detail"]
    assert err(accept_terms=False) == "terms_required"
    iin = make_iin()
    assert err(iin=iin[:11] + str((int(iin[11]) + 1) % 10)) == "bad_iin"
    assert err(phone="+7(701)-12") == "bad_phone"
    assert err(password="alllowercase1") == "weak_password"


def test_alembic_ignores_library_schema(db):
    """Таблицы библиотеки DaraUstaz живут в схеме library и не должны попадать в автогенерацию DaraLearn."""
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext

    from app.core.db import Base, engine

    with engine.begin() as conn:
        conn.execute(text("create schema if not exists library"))
        conn.execute(text("create table if not exists library.probe_cards (id serial primary key)"))
    try:
        with engine.connect() as conn:
            diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
        assert not [d for d in diff if "library" in repr(d) or "probe_cards" in repr(d)]
    finally:
        with engine.begin() as conn:
            conn.execute(text("drop schema library cascade"))
