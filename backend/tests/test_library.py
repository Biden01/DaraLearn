"""Библиотека DaraUstaz внутри платформы: каталог, ҚМЖ, тесты учителя."""
import pytest

from app.core.config import settings
from app.modules.library.models import Card, CardPlatformSubject, LibSubject, LibWindow
from tests.conftest import client, uid


@pytest.fixture(autouse=True)
def _files(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "library_data_dir", str(tmp_path))


@pytest.fixture
def lib(db):
    """Тип материала, предмет библиотеки, привязанный к предмету платформы, и одна карточка с файлом."""
    slug = f"m{uid()}"
    w = LibWindow(name=f"Презентации {uid()}")
    s = LibSubject(name="Математика", code=f"math_{uid()}", platform_slug=slug)
    db.add_all([w, s])
    db.flush()
    c = Card(name=f"Дроби {uid()}", description="Сложение дробей", window_id=w.id, grade=5, level="basic",
             file_path="media/cards/drobi.pdf", img1_url="media/cards/drobi.png")
    db.add(c)
    db.flush()
    db.add(CardPlatformSubject(card_id=c.id, slug=slug))
    db.commit()
    return {"slug": slug, "window": w.id, "subject": s, "card": c.id, "name": c.name}


def test_catalog_open_to_guests_without_files(lib):
    g = client()
    page = g.ok("GET", "/api/library/cards", params={"subject": lib["slug"]})
    assert page["total"] == 1 and page["items"][0]["id"] == lib["card"]
    assert page["items"][0]["image"] == "/media/cards/drobi.png"
    assert "file" not in page["items"][0]

    f = g.ok("GET", "/api/library/facets", params={"subject": lib["slug"]})
    assert f["total"] == 1
    assert {"key": lib["slug"], "count": 1} in f["subjects"]  # фасет предмета не сужается сам собой
    assert f["levels"] == [{"key": "basic", "count": 1}] and f["grades"] == [{"key": 5, "count": 1}]

    prev = g.ok("GET", f"/api/library/cards/{lib['card']}/preview")
    assert prev["name"] == lib["name"] and "file" not in prev
    assert g.get(f"/api/library/cards/{lib['card']}").status_code == 401


def test_search_and_filters(lib):
    g = client()
    assert g.ok("GET", "/api/library/cards", params={"q": lib["name"][-8:]})["total"] == 1
    assert g.ok("GET", "/api/library/cards", params={"subject": lib["slug"], "level": "senior"})["total"] == 0
    assert g.ok("GET", "/api/library/cards", params={"subject": lib["slug"], "type_id": lib["window"]})["total"] == 1


def test_lang_filter_splits_kazakh_and_russian(lib, db):
    """Ustaz-тен келген карточкаларда бөлек тіл өрісі жоқ — қазақшаға тән әріптер бойынша ажыратамыз."""
    kk = Card(name=f"Бөлшектерді қосу {uid()}", description="Ортақ бөлімге келтіру", window_id=lib["window"], grade=5)
    db.add(kk)
    db.commit()

    g = client()
    own = {"type_id": lib["window"]}
    assert g.ok("GET", "/api/library/cards", params={**own, "lang": "ru"})["total"] == 1
    assert g.ok("GET", "/api/library/cards", params={**own, "lang": "kk"})["total"] == 1
    f = g.ok("GET", "/api/library/facets", params=own)
    assert {"key": "kk", "count": 1} in f["langs"]
    assert {"key": "ru", "count": 1} in f["langs"]


def test_teacher_opens_card_and_favorites(lib, school):
    t = school["teacher"]
    c = t.ok("GET", f"/api/library/cards/{lib['card']}")
    assert c["file"] == "/media/cards/drobi.pdf" and c["favorite"] is False and c["can_edit"] is False
    assert c["access"]["allowed"] is True
    t.ok("PUT", f"/api/library/cards/{lib['card']}/favorite")
    t.ok("PUT", f"/api/library/cards/{lib['card']}/favorite")  # повтор не дублирует
    assert t.ok("GET", f"/api/library/cards/{lib['card']}")["favorites"] == 1
    assert [i["id"] for i in t.ok("GET", "/api/library/favorites")["items"]] == [lib["card"]]
    t.ok("DELETE", f"/api/library/cards/{lib['card']}/favorite")
    assert t.ok("GET", "/api/library/favorites")["total"] == 0


def test_students_have_no_library(lib, school):
    from tests.conftest import register
    s = register()
    assert s.get(f"/api/library/cards/{lib['card']}").status_code == 403


def test_own_material_upload_and_rights(lib, school, admin, tmp_path):
    t = school["teacher"]
    made = t.ok("POST", "/api/library/cards", 201,
                data={"name": "Мой конспект", "type_id": str(lib["window"]), "grade": "5", "subjects": lib["slug"]},
                files={"file": ("konspekt.pdf", b"%PDF-1.4 test", "application/pdf")})
    assert made["can_edit"] and made["file"].startswith("/uploads/documents/") and made["subjects"] == [lib["slug"]]
    assert (tmp_path / made["file"].lstrip("/")).read_bytes() == b"%PDF-1.4 test"
    assert t.ok("GET", "/api/library/mine")["items"][0]["id"] == made["id"]

    bad = t.post("/api/library/cards", data={"name": "Вирус"}, files={"file": ("x.exe", b"MZ", "application/x")})
    assert bad.status_code == 400
    assert t.post("/api/library/cards", data={"name": "Пусто"}).status_code == 400

    other = school["curator"]
    assert other.patch(f"/api/library/cards/{made['id']}", json={"name": "Чужое"}).status_code == 403
    assert admin.ok("PATCH", f"/api/library/cards/{made['id']}", json={"name": "Поправил модератор"})["name"] \
        == "Поправил модератор"
    t.ok("DELETE", f"/api/library/cards/{made['id']}", 204)
    assert not (tmp_path / made["file"].lstrip("/")).exists()


def test_kmzh_by_platform_subject(lib, school):
    t = school["teacher"]
    p = t.ok("POST", "/api/library/kmzh", 201, json={"title": "Сложение дробей", "subject": lib["slug"], "grade": 5,
                                                     "quarter": 2, "text": "Цель: складывать дроби"})
    assert p["code"] == lib["subject"].code and p["can_edit"]
    lst = t.ok("GET", "/api/library/kmzh", params={"subject": lib["slug"], "grade": 5, "quarter": 2})
    assert [i["id"] for i in lst["items"]] == [p["id"]]
    assert t.ok("GET", "/api/library/kmzh", params={"mine": True})["total"] >= 1

    f = t.ok("POST", f"/api/library/kmzh/{p['id']}/files", 201,
             files={"file": ("plan.docx", b"PK docx", "application/octet-stream")})
    assert f["type"] == "DOCX"
    d = t.ok("GET", f"/api/library/kmzh/{p['id']}")
    assert d["files"] == 1 and d["file_list"][0]["url"] == f["url"]

    other = school["curator"]
    assert other.patch(f"/api/library/kmzh/{p['id']}", json={"title": "Чужое"}).status_code == 403
    assert other.delete(f"/api/library/kmzh/files/{f['id']}").status_code == 403
    t.ok("DELETE", f"/api/library/kmzh/files/{f['id']}", 204)
    t.ok("DELETE", f"/api/library/kmzh/{p['id']}", 204)
    assert t.get(f"/api/library/kmzh/{p['id']}").status_code == 404


QUIZ = {"title": "Дроби: проверка", "subject": "math", "duration": 15, "questions": [
    {"text": "1/2 + 1/2 = ?", "answers": [{"text": "1", "correct": True}, {"text": "2/4"}]},
    {"text": "1/3 + 1/3 = ?", "answers": [{"text": "2/6"}, {"text": "2/3", "correct": True}, {"text": "1"}]},
]}


def test_teacher_test_link_and_results(school):
    t, other = school["teacher"], school["curator"]
    made = t.ok("POST", "/api/library/tests", 201, json=QUIZ)
    assert made["questions"][0]["answers"][0]["correct"] is True and made["can_edit"]

    seen = other.ok("GET", f"/api/library/tests/{made['id']}")
    assert "correct" not in seen["questions"][0]["answers"][0] and not seen["can_edit"]
    assert other.put(f"/api/library/tests/{made['id']}", json=QUIZ).status_code == 403

    two_right = {**QUIZ, "questions": [{"text": "?", "answers": [{"text": "a", "correct": True},
                                                                 {"text": "b", "correct": True}]}]}
    assert t.post("/api/library/tests", json=two_right).status_code == 422

    link = t.ok("POST", f"/api/library/tests/{made['id']}/links", 201, json={"group_name": "5А"})
    pupil = client()
    shown = pupil.ok("GET", f"/api/library/tests/go/{link['code']}")
    assert shown["group_name"] == "5А" and "correct" not in shown["questions"][1]["answers"][1]
    q1, q2 = made["questions"]
    res = pupil.ok("POST", f"/api/library/tests/go/{link['code']}",
                   json={"name": "Айгерим", "answers": {q1["id"]: q1["answers"][0]["id"], q2["id"]: q2["answers"][0]["id"]},
                         "seconds": 300, "warnings": 2})
    assert (res["correct"], res["total"], res["percent"]) == (1, 2, 50)

    r = t.ok("GET", f"/api/library/tests/{made['id']}/results")
    assert r["results"][0]["name"] == "Айгерим" and r["results"][0]["group"] == "5А"
    assert r["results"][0]["warnings"] == 2 and r["results"][0]["seconds"] == 300
    assert r["links"][0]["attempts"] == 1
    # ссылки и результаты другого учителя не видны
    assert other.ok("GET", f"/api/library/tests/{made['id']}/results")["results"] == []

    mine = other.ok("POST", f"/api/library/tests/{made['id']}/copy", 201)
    assert mine["can_edit"] and mine["author_id"] != made["author_id"] and len(mine["questions"]) == 2
    assert pupil.get("/api/library/tests/go/nope").status_code == 404


def test_file_url_prefixes():
    from app.modules.library.deps import file_url
    assert file_url("files/qmj/a.pdf") == "/media/files/qmj/a.pdf"  # пути прежнего сервиса лежат в media/
    assert file_url("question_photos/q.png") == "/media/question_photos/q.png"
    assert file_url("uploads/documents/x.pdf") == "/uploads/documents/x.pdf"
    assert file_url("media/cards/c.png") == "/media/cards/c.png"
    assert file_url("https://x.kz/a") == "https://x.kz/a"
    assert file_url(None) is None and file_url("None") is None
