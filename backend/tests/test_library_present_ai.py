"""Презентации от ИИ: генерация в шаблон или простой дизайн, правка черновика, переписать слайд, шаблоны."""
import json
from io import BytesIO

import pytest
from pptx import Presentation as Pptx

from app.core.config import settings
from app.modules.library import slides
from app.modules.tutor import gateway

DECK = {"title": "Фотосинтез", "slides": [
    {"type": "title", "title": "Фотосинтез", "subtitle": "Биология · 6"},
    {"type": "content", "title": "Цели", "content": ["понять процесс", "назвать условия"]},
    {"type": "two_column", "title": "Свет и тьма", "left_content": "день\nсвет", "right_content": ["ночь"]},
    {"type": "image", "title": "Лист", "description": "строение листа"},
]}


@pytest.fixture(autouse=True)
def env(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))
    monkeypatch.setattr(settings, "llm_api_key", "sk-test")
    monkeypatch.setattr(slides, "convert_sync", lambda pid, src: [f"presentations/{pid}/slide_001.png"])

    def fake(system, messages, **_):
        if "Перепиши этот слайд" in messages[-1]["content"]:
            return json.dumps({"type": "content", "title": "Проще", "content": ["коротко"]}), 5, 5
        return json.dumps(DECK, ensure_ascii=False), 50, 400
    monkeypatch.setattr(gateway, "complete", fake)
    return tmp_path


BODY = {"subject": "Биология", "grade": "6", "topic": "Фотосинтез", "lang": "ru", "slides": 6}


def _pptx_bytes() -> bytes:
    out = BytesIO()
    Pptx().save(out)
    return out.getvalue()


def test_generate_edit_rewrite_download(school, env):
    t = school["teacher"]
    p = t.ok("POST", "/api/library/present/presentations/generate", 201, json=BODY)
    assert p["source"] == "ai" and p["title"] == "Фотосинтез"
    assert t.ok("GET", f"/api/library/present/presentations/{p['id']}")["status"] == "ready"
    d = t.ok("GET", f"/api/library/present/presentations/{p['id']}/draft")
    assert d["template_id"] is None and [s["type"] for s in d["slides"]] == ["title", "content", "two_column", "content"]
    assert d["slides"][2]["left_content"] == ["день", "свет"] and d["slides"][3]["content"] == ["строение листа"]

    f = t.get(f"/api/library/present/presentations/{p['id']}/file")
    assert f.status_code == 200 and len(Pptx(BytesIO(f.content)).slides) == 4

    new = t.ok("POST", f"/api/library/present/presentations/{p['id']}/slides/rewrite",
               json={"slide": d["slides"][1], "instruction": "сделай проще"})
    assert new["slide"] == {"type": "content", "title": "Проще", "content": ["коротко"]}

    slides_ = d["slides"][:2] + [new["slide"]]
    t.ok("PUT", f"/api/library/present/presentations/{p['id']}/draft", json={"title": "Фотосинтез 6А", "slides": slides_})
    f = t.get(f"/api/library/present/presentations/{p['id']}/file")
    assert len(Pptx(BytesIO(f.content)).slides) == 3
    assert t.ok("GET", f"/api/library/present/presentations/{p['id']}")["title"] == "Фотосинтез 6А"
    assert len(list((env / "uploads" / "presentation_sources").iterdir())) == 1  # старый исходник удалён

    assert school["curator"].get(f"/api/library/present/presentations/{p['id']}/draft").status_code == 404
    up = t.ok("POST", "/api/library/present/presentations/upload", 201,
              files={"file": ("a.pdf", b"%PDF", "application/pdf")})
    assert t.get(f"/api/library/present/presentations/{up['id']}/draft").status_code == 409


def test_templates_admin_and_auto_pick(school, admin):
    t = school["teacher"]
    assert t.post("/api/library/present/admin/templates", data={"name": "x"},
                  files={"file": ("t.pptx", _pptx_bytes(), "application/octet-stream")}).status_code == 403
    assert admin.post("/api/library/present/admin/templates", data={"name": "x"},
                      files={"file": ("t.pptx", b"not a pptx", "application/octet-stream")}).status_code == 400
    bio = admin.ok("POST", "/api/library/present/admin/templates", 201, data={"name": "Жасыл жапырақ", "subject": "Биология"},
                   files={"file": ("bio.pptx", _pptx_bytes(), "application/octet-stream")})
    hist = admin.ok("POST", "/api/library/present/admin/templates", 201, data={"name": "Ескі қала", "subject": "Тарих"},
                    files={"file": ("h.pptx", _pptx_bytes(), "application/octet-stream")})
    assert bio["layout_count"] > 3
    assert {x["id"] for x in t.ok("GET", "/api/library/present/templates")} == {bio["id"], hist["id"]}

    p = t.ok("POST", "/api/library/present/presentations/generate", 201, json=BODY)
    assert t.ok("GET", f"/api/library/present/presentations/{p['id']}/draft")["template_id"] == bio["id"]
    p2 = t.ok("POST", "/api/library/present/presentations/generate", 201, json={**BODY, "template": str(hist["id"])})
    assert t.ok("GET", f"/api/library/present/presentations/{p2['id']}/draft")["template_id"] == hist["id"]
    p3 = t.ok("POST", "/api/library/present/presentations/generate", 201, json={**BODY, "template": "none"})
    assert t.ok("GET", f"/api/library/present/presentations/{p3['id']}/draft")["template_id"] is None

    admin.ok("PATCH", f"/api/library/present/admin/templates/{hist['id']}", json={"is_active": False})
    assert [x["id"] for x in t.ok("GET", "/api/library/present/templates")] == [bio["id"]]
    assert t.post("/api/library/present/presentations/generate",
                  json={**BODY, "template": str(hist["id"])}).status_code == 400
    admin.ok("DELETE", f"/api/library/present/admin/templates/{bio['id']}", 204)
    assert t.ok("GET", f"/api/library/present/presentations/{p['id']}/draft")["template_id"] is None


def test_generation_costs_credits(school, monkeypatch):
    monkeypatch.setattr(settings, "library_paywall", True)
    t = school["teacher"]
    t.ok("POST", "/api/library/present/presentations/generate", 201, json=BODY)
    assert t.ok("GET", "/api/library/billing/me")["credits"]["total"] == 15
    t.ok("POST", "/api/library/present/presentations/generate", 201, json=BODY)
    r = t.post("/api/library/present/presentations/generate", json=BODY)
    assert r.status_code == 402
