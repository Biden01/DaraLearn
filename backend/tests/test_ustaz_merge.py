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

from sqlalchemy import select, text  # noqa: E402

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

    # вход только по ИИН: телефон больше не подходит
    assert client().post("/api/auth/login", json={"login": user.phone[2:], "password": "Secret123"}).status_code == 401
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
    """Таблицы библиотеки DaraUstaz живут в схеме library: их миграции пишутся руками, автогенерация их не трогает."""
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext

    from app.core.db import Base, engine
    from app.models import alembic_include_object

    with engine.begin() as conn:
        conn.execute(text("create schema if not exists library"))
        conn.execute(text("create table if not exists library.probe_cards (id serial primary key)"))
    try:
        with engine.connect() as conn:
            ctx = MigrationContext.configure(conn, opts={"include_object": alembic_include_object})
            diff = compare_metadata(ctx, Base.metadata)
        assert not [d for d in diff if "library" in repr(d) or "probe_cards" in repr(d)]
    finally:
        with engine.begin() as conn:
            conn.execute(text("drop table if exists library.probe_cards"))


def test_link_ustaz_account_moves_library_data(db):
    """Учитель DaraLearn (email) привязывает свой старый аккаунт Ustaz: данные библиотеки переезжают, дубль удаляется."""
    from app.core.db import engine

    with engine.begin() as conn:
        conn.execute(text("create schema if not exists library"))
        conn.execute(text("""create table if not exists library.lt_materials (
            id serial primary key, owner_id int references public.users(id) on delete cascade)"""))
        conn.execute(text("""create table if not exists library.lt_favs (
            user_id int references public.users(id) on delete cascade, card_id int, primary key (user_id, card_id))"""))
        conn.execute(text("""create table if not exists library.platform_subscriptions (
            id serial primary key, user_id int unique references public.users(id) on delete cascade, end_date date)"""))
    try:
        iin = make_iin()
        old = User(name="Ustaz", iin=iin, phone=make_phone(), ustaz_id=900000 + random.randint(1, 99999),
                   role="teacher", password_hash=django_hash("Secret123"), library_admin=True)
        db.add(old)
        db.commit()
        old_id = old.id
        c = client()
        email = f"t{random.randint(1, 10**9)}@test.kz"
        c.ok("POST", "/api/auth/register", 201, json={"email": email, "password": "secret123", "name": "Teacher"})
        me = db.scalar(select(User).where(User.email == email))
        me.role = "teacher"
        db.commit()
        with engine.begin() as conn:
            conn.execute(text("insert into library.lt_materials (owner_id) values (:o), (:o)"), {"o": old_id})
            conn.execute(text("insert into library.lt_favs values (:o, 1), (:o, 2), (:m, 1)"), {"o": old_id, "m": me.id})
            conn.execute(text("insert into library.platform_subscriptions (user_id, end_date, created_at, updated_at) values (:o, '2030-01-01', now(), now()), (:m, '2027-01-01', now(), now())"),
                         {"o": old_id, "m": me.id})

        assert c.post("/api/auth/link-ustaz", json={"login": iin, "password": "wrong"}).status_code == 400
        out = c.ok("POST", "/api/auth/link-ustaz", json={"login": iin, "password": "Secret123"})
        assert out["id"] == me.id

        db.expunge_all()
        assert db.scalar(select(User).where(User.id == old_id)) is None
        me = db.scalar(select(User).where(User.id == out["id"]))
        assert me.iin == iin and me.ustaz_id and me.library_admin
        with engine.connect() as conn:
            assert conn.execute(text("select count(*) from library.lt_materials where owner_id = :m"), {"m": me.id}).scalar() == 2
            assert sorted(r[0] for r in conn.execute(text("select card_id from library.lt_favs where user_id = :m"), {"m": me.id})) == [1, 2]
            assert str(conn.execute(text("select end_date from library.platform_subscriptions where user_id = :m"), {"m": me.id}).scalar()) == "2030-01-01"
        # повторно — уже привязан; вход теперь по ИИН с паролем DaraLearn
        assert c.post("/api/auth/link-ustaz", json={"login": iin, "password": "Secret123"}).status_code == 409
        client().ok("POST", "/api/auth/login", json={"login": iin, "password": "secret123"})
    finally:
        db.rollback()  # иначе открытая транзакция с users держит блокировку и DROP ждёт вечно
        with engine.begin() as conn:  # схема library — часть миграций платформы (0026), удаляем только пробные таблицы
            conn.execute(text("drop table if exists library.lt_materials, library.lt_favs"))
