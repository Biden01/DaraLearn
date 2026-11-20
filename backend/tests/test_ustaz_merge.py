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
