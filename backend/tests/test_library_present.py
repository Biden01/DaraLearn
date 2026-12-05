"""Презентации учителя и показ на уроке: загрузка → слайды → показ → пульт по QR → листание."""
import pytest

from app.core.config import settings
from app.modules.library import slides
from tests.conftest import client


@pytest.fixture(autouse=True)
def _files(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))
    # LibreOffice в тестах не нужен: «конвертер» отдаёт три слайда
    monkeypatch.setattr(slides, "convert_sync",
                        lambda pid, src: [f"presentations/{pid}/slide_{i:03d}.png" for i in (1, 2, 3)])


def _ready(t):
    p = t.ok("POST", "/api/library/present/presentations/upload", 201, data={"title": "Дроби"},
             files={"file": ("drobi.pptx", b"PK pptx", "application/octet-stream")})
    assert p["status"] == "processing"
    p = t.ok("GET", f"/api/library/present/presentations/{p['id']}")  # фоновая задача уже отработала
    assert p["status"] == "ready" and p["slide_count"] == 3 and p["slides"][0].startswith(f"/media/presentations/{p['id']}/")
    return p


def test_upload_rules_and_ownership(school, monkeypatch):
    t = school["teacher"]
    assert t.post("/api/library/present/presentations/upload",
                  files={"file": ("x.docx", b"PK", "application/octet-stream")}).status_code == 400
    p = _ready(t)
    assert school["curator"].get(f"/api/library/present/presentations/{p['id']}").status_code == 404
    assert [x["id"] for x in t.ok("GET", "/api/library/present/presentations")][0] == p["id"]

    def boom(pid, src):
        raise slides.SlideConversionError("soffice is not installed in this image")
    monkeypatch.setattr(slides, "convert_sync", boom)
    bad = t.ok("POST", "/api/library/present/presentations/upload", 201,
               files={"file": ("y.pdf", b"%PDF", "application/pdf")})
    bad = t.ok("GET", f"/api/library/present/presentations/{bad['id']}")
    assert bad["status"] == "failed" and "soffice" in bad["error"]
    assert t.post("/api/library/present/sessions", json={"presentation_id": bad["id"]}).status_code == 409


def test_live_show_with_phone_remote(school):
    t = school["teacher"]
    p = _ready(t)
    show = t.ok("POST", "/api/library/present/sessions", 201, json={"presentation_id": p["id"]})
    code = show["show_code"]
    room = client()
    pub = room.ok("GET", f"/api/library/present/sessions/{code.upper().replace('-', ' ')}")
    assert pub["title"] == "Дроби" and pub["slide_count"] == 3

    with room.websocket_connect(f"/api/library/present/ws/{code}") as screen:
        screen.send_json({"type": "hello", "role": "screen"})
        assert screen.receive_json() == {"type": "welcome", "role": "screen"}
        init = screen.receive_json()
        assert init["type"] == "init" and init["slide"] == 0 and len(init["slide_urls"]) == 3
        token = screen.receive_json()["pairing_token"]

        phone = client()
        with phone.websocket_connect(f"/api/library/present/ws/{code}") as ctl:
            ctl.send_json({"type": "hello", "role": "controller", "pairing_token": "wrong"})
            assert ctl.receive_json() == {"type": "error", "code": "pairing_invalid"}
        with phone.websocket_connect(f"/api/library/present/ws/{code}") as ctl:
            ctl.send_json({"type": "hello", "role": "controller", "pairing_token": token})
            w = ctl.receive_json()
            assert w["type"] == "welcome" and w["controller_key"]
            assert ctl.receive_json()["type"] == "init"
            assert screen.receive_json() == {"type": "paired"}
            assert screen.receive_json()["controllers"] == 1
            ctl.send_json({"type": "next"})
            assert screen.receive_json()["slide"] == 1
            assert ctl.receive_json()["slide"] == 1
            ctl.send_json({"type": "laser", "x": 0.3, "y": 2, "on": True})
            assert screen.receive_json() == {"type": "laser", "x": 0.3, "y": 1.0, "on": True}
        key = w["controller_key"]
        # QR одноразовый; ключ телефона работает и после переподключения
        with phone.websocket_connect(f"/api/library/present/ws/{code}") as ctl:
            ctl.send_json({"type": "hello", "role": "controller", "pairing_token": token})
            assert ctl.receive_json()["code"] == "pairing_invalid"
        with phone.websocket_connect(f"/api/library/present/ws/{code}") as ctl:
            ctl.send_json({"type": "hello", "role": "controller", "controller_key": key})
            assert ctl.receive_json() == {"type": "welcome", "role": "controller"}
        # владелец показа — по своей сессии, без QR
        with t.websocket_connect(f"/api/library/present/ws/{code}") as own:
            own.send_json({"type": "hello", "role": "controller"})
            assert own.receive_json()["type"] == "welcome"
            assert own.receive_json()["slide"] == 1  # позиция слайда сохранилась

    assert room.ok("GET", f"/api/library/present/sessions/{code}")["current_slide"] == 1
    t.ok("POST", f"/api/library/present/sessions/{code}/end", 204)
    assert room.get(f"/api/library/present/sessions/{code}").status_code == 404
    with room.websocket_connect(f"/api/library/present/ws/{code}") as screen:
        screen.send_json({"type": "hello", "role": "screen"})
        assert screen.receive_json()["code"] == "show_not_found"


def test_restart_ends_previous_show_and_delete(school):
    t = school["teacher"]
    p = _ready(t)
    first = t.ok("POST", "/api/library/present/sessions", 201, json={"presentation_id": p["id"]})["show_code"]
    second = t.ok("POST", "/api/library/present/sessions", 201, json={"presentation_id": p["id"]})["show_code"]
    g = client()
    if first != second:
        assert g.get(f"/api/library/present/sessions/{first}").status_code == 404
    assert g.get(f"/api/library/present/sessions/{second}").status_code == 200
    t.ok("DELETE", f"/api/library/present/presentations/{p['id']}", 204)
    assert g.get(f"/api/library/present/sessions/{second}").status_code == 404
