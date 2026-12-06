"""Защита от перебора: ошибки регистрации не блокируют вход; вход блокируется только неверными паролями на аккаунт."""
from tests.conftest import Client, app, register, uid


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
