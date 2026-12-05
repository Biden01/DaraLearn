"""«Забыли пароль?» учителя DaraUstaz: заявка с документом → решение модератора → новый пароль."""
import pytest

from app.core.config import settings
from tests.conftest import client
from tests.test_ustaz_merge import teacher_payload


@pytest.fixture(autouse=True)
def _files(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))


def _ask(iin: str, pdf: bytes = b"%PDF-1.4 passport"):
    return client().post("/api/auth/reset-password/request", data={"iin": iin},
                         files={"document": ("id.pdf", pdf, "application/pdf")})


def test_reset_needs_moderator_approval(admin, school):
    p = teacher_payload()
    client().ok("POST", "/api/auth/register-teacher", 201, json=p)
    assert _ask(p["iin"], b"not a pdf").status_code == 400
    r = _ask(p["iin"])
    assert r.status_code == 201
    token = r.json()["token"]
    g = client()
    assert g.ok("GET", f"/api/auth/reset-password/{token}")["status"] == "pending"
    assert g.post(f"/api/auth/reset-password/{token}", json={"password": "NewPass123"}).status_code == 400

    assert school["teacher"].get("/api/library/admin/password-resets").status_code == 403
    item = next(i for i in admin.ok("GET", "/api/library/admin/password-resets") if i["iin"] == p["iin"])
    doc = admin.get(f"/api/library/admin/password-resets/{item['id']}/document")
    assert doc.status_code == 200 and doc.content.startswith(b"%PDF")
    admin.ok("POST", f"/api/library/admin/password-resets/{item['id']}/approve")
    assert admin.post(f"/api/library/admin/password-resets/{item['id']}/reject").status_code == 400

    assert g.post(f"/api/auth/reset-password/{token}", json={"password": "weak"}).status_code == 422
    g.ok("POST", f"/api/auth/reset-password/{token}", json={"password": "NewPass123"})
    assert g.post(f"/api/auth/reset-password/{token}", json={"password": "NewPass456"}).status_code == 400
    client().ok("POST", "/api/auth/login", json={"login": p["iin"], "password": "NewPass123"})
    assert client().post("/api/auth/login", json={"login": p["iin"], "password": p["password"]}).status_code == 401


def test_reset_unknown_or_bad_iin():
    from tests.test_ustaz_merge import make_iin
    assert _ask(make_iin()).status_code == 404
    assert _ask("123456789012").status_code == 422
