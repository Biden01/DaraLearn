"""Защита от перебора: ошибки регистрации не блокируют вход; вход блокируется только неверными паролями на аккаунт."""
import random

from tests.conftest import Client, app, register, uid
from tests.test_ustaz_merge import make_iin as _iin


def test_registration_errors_do_not_block_login():
    ip = {"x-forwarded-for": f"10.9.{uid()[:2]}.1"}
    email = f"lim{uid()}@test.kz"
    register(email)
    c = Client(app, headers=ip)
    for _ in range(25):  # ошибки заполнения формы — не считаются
        assert c.post("/api/auth/register-teacher", json={"iin": "000000000000", "phone": "1", "name": "x",
                                                          "password": "weak", "accept_terms": True}).status_code == 422
    for _ in range(15):  # «уже занято» — считается, но только для регистрации
        c.post("/api/auth/register", json={"email": email, "password": "secret123", "name": "x"})
    assert c.post("/api/auth/register", json={"email": email, "password": "secret123", "name": "x"}).status_code == 429
    assert c.post("/api/auth/login", json={"login": email, "password": "secret123"}).status_code == 200


def test_wrong_passwords_block_only_that_account():
    ip = {"x-forwarded-for": f"10.8.{uid()[:2]}.1"}
    a, b = f"a{uid()}@test.kz", f"b{uid()}@test.kz"
    register(a), register(b)
    c = Client(app, headers=ip)
    for _ in range(10):
        assert c.post("/api/auth/login", json={"login": a, "password": "wrong-pass"}).status_code == 401
    assert c.post("/api/auth/login", json={"login": a, "password": "secret123"}).status_code == 429
    assert c.post("/api/auth/login", json={"login": b, "password": "secret123"}).status_code == 200  # коллега с того же IP входит


def test_old_ustaz_teacher_reregisters_and_manager_temp_password(admin, db):
    """Старый учитель Ustaz забыл пароль: регистрация с тем же ИИН и телефоном впускает его в прежний аккаунт."""
    import hashlib, base64
    from app.modules.school.models import User
    from tests.conftest import client
    iin = _iin()
    phone = "+7701" + str(random.randint(1000000, 9999999))
    dk = base64.b64encode(hashlib.pbkdf2_hmac("sha256", b"old", b"salt", 1000)).decode()
    u = User(iin=iin, phone=phone, name="Ескі Мұғалім", role="teacher", password_hash=f"pbkdf2_sha256$1000$salt${dk}")
    db.add(u); db.commit()
    body = {"iin": iin, "phone": "8" + phone[2:], "name": "Жаңа", "password": "Newpass123", "accept_terms": True}
    c = client()
    assert c.post("/api/auth/register-teacher", json={**body, "phone": "87779998877"}).json()["detail"] == "iin_taken"  # чужой телефон
    r = c.post("/api/auth/register-teacher", json=body)
    assert r.status_code == 200 and r.json()["id"] == u.id and r.json()["name"] == "Ескі Мұғалім"
    assert client().post("/api/auth/login", json={"login": iin, "password": "Newpass123"}).status_code == 200
    assert client().post("/api/auth/register-teacher", json={**body, "password": "Other123x"}).json()["detail"] == "iin_taken"  # уже активен

    r = admin.ok("POST", f"/api/library/admin/users/{u.id}/password")
    assert r["login"] == iin and len(r["password"]) == 8
    c2 = client()
    assert c2.post("/api/auth/login", json={"login": iin, "password": r["password"]}).json()["must_change_password"] is True


def test_forgot_password_by_iin_and_phone(db):
    """«Забыли пароль?»: старый учитель Ustaz вводит ИИН и телефон из базы — меняет пароль и входит в свой аккаунт."""
    import hashlib, base64
    from app.modules.school.models import User
    from tests.conftest import client
    iin, phone = _iin(), "+7702" + str(random.randint(1000000, 9999999))
    dk = base64.b64encode(hashlib.pbkdf2_hmac("sha256", b"old", b"salt", 1000)).decode()
    u = User(iin=iin, phone=phone, name="Ұмытқан Мұғалім", role="teacher", password_hash=f"pbkdf2_sha256$1000$salt${dk}")
    db.add(u); db.commit()
    c = client()
    body = {"iin": iin, "phone": "8" + phone[2:], "password": "Fresh1234"}
    assert c.post("/api/auth/reset-by-phone", json={**body, "phone": "87000000000"}).status_code == 404  # не тот телефон
    assert c.post("/api/auth/reset-by-phone", json={**body, "password": "weakweak"}).status_code == 422
    r = c.post("/api/auth/reset-by-phone", json=body)
    assert r.status_code == 200 and r.json()["id"] == u.id
    assert c.get("/api/auth/me").json()["id"] == u.id  # сразу вошёл
    assert client().post("/api/auth/login", json={"login": iin, "password": "Fresh1234"}).status_code == 200
    assert client().post("/api/auth/reset-by-phone", json={**body, "password": "Again1234"}).status_code == 404  # уже активен — только по документу
