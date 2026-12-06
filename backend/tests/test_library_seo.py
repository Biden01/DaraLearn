"""Страницы для поисковиков: каталог, предмет+класс, материал, robots, sitemap — без входа."""
from app.modules.library.models import Card, CardIssue, CardPlatformSubject
from app.modules.content.models import Subject
from sqlalchemy import select
from tests.conftest import client


def test_seo_pages(db):
    slug = db.scalar(select(Subject.slug).limit(1))
    ok = Card(name="Бөлшектерді қосу — квиз", description="1", grade=5)
    bad = Card(name="Сынған материал", grade=5)
    db.add_all([ok, bad]); db.flush()
    db.add_all([CardPlatformSubject(card_id=ok.id, slug=slug), CardPlatformSubject(card_id=bad.id, slug=slug),
                CardIssue(card_id=bad.id, issue="file_missing")])
    db.commit()
    from app.modules.library import seo
    seo._counts.cache = None
    c = client()
    r = c.get(f"/api/seo/m/{ok.id}")
    assert r.status_code == 200 and "Бөлшектерді қосу — квиз" in r.text
    assert f'<link rel="canonical" href="https://ustaz.daralearn.kz/m/{ok.id}">' in r.text and "LearningResource" in r.text
    assert c.get(f"/api/seo/m/{bad.id}").status_code == 404  # битые не показываем
    assert f"/katalog/{slug}" in c.get("/api/seo/katalog").text
    g = c.get(f"/api/seo/katalog/{slug}/5")
    assert g.status_code == 200 and f"/m/{ok.id}" in g.text and f"/m/{bad.id}" not in g.text
    assert c.get(f"/api/seo/katalog/{slug}/77").status_code == 404
    sm = c.get("/api/seo/sitemap.xml").text
    assert f"https://ustaz.daralearn.kz/m/{ok.id}<" in sm and f"/m/{bad.id}<" not in sm
    assert "Sitemap: https://ustaz.daralearn.kz/sitemap.xml" in c.get("/api/seo/robots.txt").text
