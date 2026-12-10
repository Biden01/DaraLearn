"""Жаңалықтар: админ пишет, роли видят своё, бейдж непрочитанных гаснет после просмотра, черновики скрыты."""
from tests.conftest import register, uid


def test_news_flow(school, admin):
    t, student = school["teacher"], register()
    word = uid()
    assert student.post("/api/news", json={"title": "x"}).status_code == 403  # пишет только админ
    assert t.get("/api/news/admin").status_code == 403
    assert admin.post("/api/news", json={"title": "   "}).status_code == 422
    assert admin.post("/api/news", json={"title": "x", "audience": ["robot"]}).status_code == 422

    for c in (t, student):
        c.ok("POST", "/api/news/seen")
    assert t.ok("GET", "/api/news/unread")["count"] == 0

    a = admin.ok("POST", "/api/news", 201, json={"title": f"Для всех {word}", "body": "**жаңа** функция", "kind": "feature"})
    b = admin.ok("POST", "/api/news", 201, json={"title": f"Мұғалімдерге {word}", "audience": ["teacher", "teacher"]})
    d = admin.ok("POST", "/api/news", 201, json={"title": f"Черновик {word}", "published": False})
    assert b["audience"] == ["teacher"] and d["published_at"] is None

    titles = lambda c: [x["title"] for x in c.ok("GET", "/api/news")["items"] if word in x["title"]]  # noqa: E731
    assert set(titles(t)) == {a["title"], b["title"]}
    assert titles(student) == [a["title"]]
    assert t.ok("GET", "/api/news/unread")["count"] == 2
    assert student.ok("GET", "/api/news/unread")["count"] == 1
    feed = t.ok("GET", "/api/news")
    assert feed["unread"] == 2 and all(x["new"] for x in feed["items"] if word in x["title"])

    t.ok("POST", "/api/news/seen")
    assert t.ok("GET", "/api/news/unread")["count"] == 0

    # закрепили — сверху; опубликовали черновик — снова новое
    admin.ok("PATCH", f"/api/news/{a['id']}", json={"pinned": True})
    p = admin.ok("PATCH", f"/api/news/{d['id']}", json={"published": True, "title": f" Опубликовано {word} "})
    assert p["published_at"] and p["title"] == f"Опубликовано {word}"
    items = t.ok("GET", "/api/news")["items"]
    assert items[0]["id"] == a["id"] or items[0]["pinned"]
    assert t.ok("GET", "/api/news/unread")["count"] == 1
    assert any(x["id"] == d["id"] for x in admin.ok("GET", "/api/news/admin")["items"])

    admin.ok("DELETE", f"/api/news/{a['id']}", 204)
    assert admin.delete(f"/api/news/{a['id']}").status_code == 404
    assert a["title"] not in titles(student)


PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")


def test_news_banner_image(school, admin):
    t = school["teacher"]
    files = {"file": ("b.png", PNG, "image/png")}
    assert t.post("/api/news/image", files=files).status_code == 403
    assert admin.post("/api/news/image", files={"file": ("x.exe", b"MZ", "application/octet-stream")}).status_code == 400
    up = admin.ok("POST", "/api/news/image", 201, files=files)
    assert up["path"].startswith("uploads/images/") and up["url"] == "/" + up["path"]

    assert admin.post("/api/news", json={"title": "x", "image": "/etc/passwd"}).status_code == 422
    assert admin.post("/api/news", json={"title": "x", "image": "uploads/images/../../x.png"}).status_code == 422
    n = admin.ok("POST", "/api/news", 201, json={"title": f"Баннер {uid()}", "image": up["path"]})
    got = next(x for x in t.ok("GET", "/api/news")["items"] if x["id"] == n["id"])
    assert got["image_url"] == up["url"]
    assert admin.ok("PATCH", f"/api/news/{n['id']}", json={"image": None})["image_url"] is None
    admin.ok("DELETE", f"/api/news/{n['id']}", 204)


def test_tutorials(school, admin):
    t, student = school["teacher"], register()
    word = uid()
    assert t.post("/api/tutorials", json={"title": "x", "video_url": "https://youtu.be/abc"}).status_code == 403
    assert student.get("/api/tutorials").status_code == 403  # ученикам — не нужно
    assert admin.post("/api/tutorials", json={"title": "x", "video_url": "javascript:alert(1)"}).status_code == 422

    a = admin.ok("POST", "/api/tutorials", 201, json={"title": f"Кіріспе {word}", "video_url": " https://youtu.be/abc ",
                                                         "description": "ҚМЖ қалай жасау"})
    b = admin.ok("POST", "/api/tutorials", 201, json={"title": f"Скрытый {word}", "video_url": "https://vimeo.com/1",
                                                         "published": False})
    assert a["video_url"] == "https://youtu.be/abc" and b["position"] > a["position"]
    mine = [x["id"] for x in t.ok("GET", "/api/tutorials")["items"]]
    assert a["id"] in mine and b["id"] not in mine
    assert b["id"] in [x["id"] for x in admin.ok("GET", "/api/tutorials")["items"]]

    p = admin.ok("PATCH", f"/api/tutorials/{b['id']}", json={"published": True, "position": a["position"] - 1})
    assert p["published"]
    order = [x["id"] for x in t.ok("GET", "/api/tutorials")["items"]]
    assert order.index(b["id"]) < order.index(a["id"])

    # вертикальная версия для телефона: необязательная, пустая строка — нет её, убирается через ""
    assert a["video_url_mobile"] is None
    assert admin.post("/api/tutorials", json={"title": "x", "video_url": "https://youtu.be/abc",
                                              "video_url_mobile": "javascript:alert(1)"}).status_code == 422
    c = admin.ok("POST", "/api/tutorials", 201, json={"title": f"Екі формат {word}", "video_url": "https://youtu.be/abc",
                                                         "video_url_mobile": " https://youtube.com/shorts/85GU8s7r6IQ "})
    assert c["video_url_mobile"] == "https://youtube.com/shorts/85GU8s7r6IQ"
    got = next(x for x in t.ok("GET", "/api/tutorials")["items"] if x["id"] == c["id"])
    assert got["video_url_mobile"] == c["video_url_mobile"]
    assert admin.ok("PATCH", f"/api/tutorials/{c['id']}", json={"title": "y"})["video_url_mobile"] == c["video_url_mobile"]
    assert admin.ok("PATCH", f"/api/tutorials/{c['id']}", json={"video_url_mobile": ""})["video_url_mobile"] is None
    d = admin.ok("POST", "/api/tutorials", 201, json={"title": f"Бос {word}", "video_url": "https://youtu.be/abc",
                                                         "video_url_mobile": "  "})
    assert d["video_url_mobile"] is None
    for x in (a, b, c, d):
        admin.ok("DELETE", f"/api/tutorials/{x['id']}", 204)
    assert admin.delete(f"/api/tutorials/{a['id']}").status_code == 404


def test_tutorial_video_upload(school, admin):
    """Видео можно загрузить файлом, без ссылки; заменённый и удалённый файл стирается с диска."""
    from app.modules.library.deps import data_dir

    t = school["teacher"]
    files = {"file": ("dars.mp4", b"\x00\x00\x00\x18ftypmp42fake-video", "video/mp4")}
    assert t.post("/api/tutorials/video", files=files).status_code == 403
    assert admin.post("/api/tutorials/video", files={"file": ("x.exe", b"MZ", "application/octet-stream")}).status_code == 400
    up = admin.ok("POST", "/api/tutorials/video", 201, files=files)
    assert up["path"].startswith("uploads/videos/") and up["path"].endswith(".mp4") and up["url"] == "/" + up["path"]
    assert (data_dir() / up["path"]).is_file()
    assert admin.post("/api/tutorials", json={"title": "x", "video_url": "uploads/videos/../../etc/passwd"}).status_code == 422

    up2 = admin.ok("POST", "/api/tutorials/video", 201, files={"file": ("tik.mp4", b"\x00vertical", "video/mp4")})
    x = admin.ok("POST", "/api/tutorials", 201, json={"title": f"Файл {uid()}", "video_url": up["path"],
                                                         "video_url_mobile": up2["path"]})
    assert x["video_url"] == up["url"] and x["video_url_mobile"] == up2["url"]
    got = next(i for i in t.ok("GET", "/api/tutorials")["items"] if i["id"] == x["id"])
    assert got["video_url"] == up["url"]
    # форма присылает обратно адрес «/uploads/…» — это тот же файл, он не стирается
    assert admin.ok("PATCH", f"/api/tutorials/{x['id']}", json={"video_url": up["url"], "title": "y"})["video_url"] == up["url"]
    assert (data_dir() / up["path"]).is_file()
    # вертикальную версию убрали — её файл стёрт
    admin.ok("PATCH", f"/api/tutorials/{x['id']}", json={"video_url_mobile": ""})
    assert not (data_dir() / up2["path"]).exists()
    admin.ok("DELETE", f"/api/tutorials/{x['id']}", 204)
    assert not (data_dir() / up["path"]).exists()
