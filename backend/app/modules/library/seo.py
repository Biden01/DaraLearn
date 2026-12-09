"""Страницы DaraUstaz для поисковиков (ustaz.daralearn.kz): каталог «предмет → класс → материалы»,
страница каждого материала, robots.txt и sitemap.xml.

Кабинет — SPA с адресами /app#/…, которые поисковики не индексируют; здесь — обычный HTML с сервера.
nginx ustaz отдаёт сюда /katalog*, /m/*, /robots.txt, /sitemap.xml. Битые материалы (card_issues) не показываем.
"""
import json
from html import escape
from time import monotonic

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, PlainTextResponse, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.content.models import Subject
from app.modules.library.deps import file_url
from app.modules.library.models import Card, CardIssue, CardPlatformSubject, CardTopic, LibWindow

router = APIRouter(prefix="/seo", tags=["seo"])
SITE = "https://ustaz.daralearn.kz"
PER_PAGE = 120
CACHE = {"Cache-Control": "public, max-age=3600"}


def _ok():
    return Card.id.not_in(select(CardIssue.card_id))


def _subjects(db: Session) -> dict[str, str]:
    return {s.slug: (s.title or {}).get("kk") or s.slug for s in db.scalars(select(Subject))}


def _abs(url: str | None) -> str | None:
    u = file_url(url)
    return f"{SITE}{u}" if u and u.startswith("/") else u


def _ld(data: dict) -> str:
    encoded = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">{encoded}</script>'


CSS = """
*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:#f6f8fc}
a{color:#1f4fff;text-decoration:none}a:hover{text-decoration:underline}
.top{background:#fff;border-bottom:1px solid #e6eaf2}.top .in{display:flex;align-items:center;gap:18px;height:64px}
.in{max-width:1080px;margin:0 auto;padding:0 20px}.brand{display:flex;gap:10px;align-items:center;font-weight:800;color:#0f172a;font-size:18px}
.top nav{margin-left:auto;display:flex;gap:16px;align-items:center;font-size:15px}
.btn{display:inline-block;background:#1f4fff;color:#fff!important;padding:10px 18px;border-radius:12px;font-weight:600}
.btn.ghost{background:#fff;color:#1f4fff!important;border:1px solid #d6def0}
main.in{padding-top:24px;padding-bottom:48px}.crumbs{font-size:14px;color:#64748b;margin-bottom:10px}.crumbs a{color:#64748b}
h1{font-size:30px;line-height:1.2;margin:0 0 10px}h2{font-size:20px;margin:28px 0 12px}.lead{color:#475569;margin:0 0 18px;max-width:760px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.tile{background:#fff;border:1px solid #e6eaf2;border-radius:14px;padding:14px 16px;display:block;color:#0f172a}
.tile:hover{border-color:#1f4fff;text-decoration:none}.tile b{display:block}.tile span{font-size:13px;color:#64748b}
.list{background:#fff;border:1px solid #e6eaf2;border-radius:14px;padding:6px 16px;margin:0;list-style:none}
.list li{padding:10px 0;border-bottom:1px solid #eef1f6;display:flex;justify-content:space-between;gap:12px}.list li:last-child{border:0}
.list small{color:#64748b;white-space:nowrap}.card{background:#fff;border:1px solid #e6eaf2;border-radius:16px;padding:22px}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 18px}.meta span{background:#eef3ff;color:#1f4fff;border-radius:999px;padding:4px 12px;font-size:14px}
.prev{width:100%;max-height:420px;object-fit:contain;border-radius:12px;background:#f1f4fa;margin-bottom:16px}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.pager{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.pager a,.pager b{padding:6px 12px;border-radius:10px;background:#fff;border:1px solid #e6eaf2}
.promo{margin-top:28px;background:#1f4fff;color:#fff;border-radius:16px;padding:22px}.promo a.btn{background:#fff;color:#1f4fff!important}
footer{border-top:1px solid #e6eaf2;background:#fff;color:#64748b;font-size:14px}footer .in{padding:18px 20px}
@media(max-width:640px){h1{font-size:24px}.top nav a:not(.btn){display:none}}
"""


def _page(title: str, desc: str, path: str, body: str, ld: list[dict] | None = None, image: str | None = None,
          noindex: bool = False) -> HTMLResponse:
    t, d, url = escape(title), escape(desc[:300]), f"{SITE}{path}"
    img = escape(image or f"{SITE}/landing/slide-1.jpg")
    html = f"""<!doctype html><html lang="kk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{t}</title>
<meta name="description" content="{d}"><link rel="canonical" href="{url}">
{'<meta name="robots" content="noindex,follow">' if noindex else ''}
<link rel="icon" href="/du-logo.png"><meta property="og:type" content="website"><meta property="og:site_name" content="DaraUstaz">
<meta property="og:locale" content="kk_KZ"><meta property="og:title" content="{t}"><meta property="og:description" content="{d}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{img}"><meta name="twitter:card" content="summary_large_image">
<style>{CSS}</style>{''.join(_ld(x) for x in ld or [])}</head><body>
<header class="top"><div class="in"><a class="brand" href="/"><img src="/du-logo.png" alt="" width="30" height="30">DaraUstaz</a>
<nav><a href="/katalog">Материалдар</a><a href="/#tools">ЖИ құралдары</a><a href="/#plans">Тарифтер</a>
<a href="/app/">Кіру</a><a class="btn" href="/app/#register">Тегін бастау</a></nav></div></header>
<main class="in">{body}
<section class="promo"><b style="font-size:20px">ҚМЖ, БЖБ/ТЖБ, тест пен презентацияны ЖИ-мен 1 минутта жасаңыз</b>
<p style="margin:8px 0 16px;opacity:.9">Тіркелгенде 30 токен тегін. Pro — айына 2 990 ₸.</p>
<a class="btn" href="/app/#register">Тегін бастау</a></section></main>
<footer><div class="in">© DaraUstaz · <a href="/">Басты бет</a> · <a href="/katalog">Материалдар каталогы</a> ·
<a href="/app/#/legal/terms">Шарттар</a></div></footer></body></html>"""
    return HTMLResponse(html, headers=CACHE)


def _crumbs(items: list[tuple[str, str | None]]) -> tuple[str, dict]:
    html = " / ".join(f'<a href="{p}">{escape(n)}</a>' if p else escape(n) for n, p in items)
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, **({"item": f"{SITE}{p}"} if p else {})}
        for i, (n, p) in enumerate(items)]}
    return f'<div class="crumbs">{html}</div>', ld


def _n(x: int) -> str:
    return f"{x:,}".replace(",", " ")


def _grade(g: int | None) -> str:
    return f"{g}-сынып" if g else "Барлық сыныптар"


def _counts(db: Session):
    """Предмет → {класс: число материалов}; кешируем на 10 минут (страницы каталога и sitemap)."""
    now = monotonic()
    if _counts.cache and now - _counts.cache[0] < 600:
        return _counts.cache[1]
    rows = db.execute(select(CardPlatformSubject.slug, Card.grade, func.count())
                      .join(Card, Card.id == CardPlatformSubject.card_id).where(_ok())
                      .group_by(CardPlatformSubject.slug, Card.grade)).all()
    out: dict[str, dict[int | None, int]] = {}
    for slug, g, n in rows:
        out.setdefault(slug, {})[g] = n
    _counts.cache = (now, out)
    return out


_counts.cache = None


def _items(db: Session, cond, limit: int, offset: int = 0):
    return db.execute(select(Card.id, Card.name, Card.grade, LibWindow.name.label("type"), CardTopic.topic)
                      .outerjoin(LibWindow, LibWindow.id == Card.window_id)
                      .outerjoin(CardTopic, CardTopic.id == Card.topic_id)
                      .where(_ok(), *cond).order_by(Card.id.desc()).offset(offset).limit(limit)).all()


def _list_html(rows) -> str:
    return '<ul class="list">' + "".join(
        f'<li><a href="/m/{r.id}">{escape((r.name or "").strip() or "Материал")}</a>'
        f'<small>{escape(r.type or "")}{" · " + _grade(r.grade) if r.grade else ""}</small></li>' for r in rows) + "</ul>"


@router.get("/katalog", response_class=HTMLResponse)
def katalog(db: Session = Depends(get_db)):
    names, counts = _subjects(db), _counts(db)
    subj = sorted(((s, sum(g.values())) for s, g in counts.items() if s in names), key=lambda x: -x[1])
    total = sum(n for _, n in subj)
    crumbs, bl = _crumbs([("DaraUstaz", "/"), ("Материалдар", None)])
    tiles = "".join(f'<a class="tile" href="/katalog/{s}"><b>{escape(names[s])}</b><span>{_n(n)} материал</span></a>'
                    for s, n in subj)
    body = f"""{crumbs}<h1>Мұғалімге арналған материалдар каталогы</h1>
<p class="lead">{_n(total)} дайын материал: дидактикалық ойындар, квиз, анимация, электронды оқулықтар, презентациялар —
пәндер мен сыныптар бойынша. Материалды ашып, сабақта бірден қолдана аласыз.</p><div class="grid">{tiles}</div>"""
    return _page("Мұғалімге арналған материалдар каталогы — пәндер мен сыныптар | DaraUstaz",
                 f"{total} дайын материал мұғалімге: дидактикалық ойындар, квиз, анимация, презентациялар. "
                 "Математика, ағылшын тілі, информатика, тарих, қазақ тілі және т.б.", "/katalog", body, [bl])


@router.get("/katalog/{slug}", response_class=HTMLResponse)
def subject(slug: str, db: Session = Depends(get_db)):
    names, counts = _subjects(db), _counts(db)
    if slug not in counts or slug not in names:
        raise HTTPException(404)
    name, grades = names[slug], counts[slug]
    crumbs, bl = _crumbs([("DaraUstaz", "/"), ("Материалдар", "/katalog"), (name, None)])
    tiles = "".join(f'<a class="tile" href="/katalog/{slug}/{g}"><b>{name} · {g}-сынып</b><span>{n} материал</span></a>'
                    for g, n in sorted((g, n) for g, n in grades.items() if g))
    rows = _items(db, [CardPlatformSubject.slug == slug, Card.id == CardPlatformSubject.card_id], 60)
    body = f"""{crumbs}<h1>{escape(name)} — мұғалімге арналған материалдар</h1>
<p class="lead">{escape(name)} пәні бойынша {sum(grades.values())} дайын материал: дидактикалық ойындар, квиз, анимация,
презентациялар. Сыныпты таңдаңыз.</p><div class="grid">{tiles}</div><h2>Жаңа материалдар</h2>{_list_html(rows)}"""
    return _page(f"{name} — материалдар, ойындар, квиз, презентациялар | DaraUstaz",
                 f"{name} пәні бойынша мұғалімге {sum(grades.values())} дайын материал: дидактикалық ойындар, квиз, "
                 "анимация, презентация. ҚМЖ мен БЖБ-ны ЖИ-мен жасау.", f"/katalog/{slug}", body, [bl])


@router.get("/katalog/{slug}/{grade}", response_class=HTMLResponse)
def subject_grade(slug: str, grade: int, page: int = Query(1, ge=1, le=500), db: Session = Depends(get_db)):
    names, counts = _subjects(db), _counts(db)
    n = (counts.get(slug) or {}).get(grade)
    if slug not in names or not n:
        raise HTTPException(404)
    name = names[slug]
    pages = (n + PER_PAGE - 1) // PER_PAGE
    if page > pages:
        raise HTTPException(404)
    rows = _items(db, [CardPlatformSubject.slug == slug, Card.id == CardPlatformSubject.card_id, Card.grade == grade],
                  PER_PAGE, (page - 1) * PER_PAGE)
    types = sorted({r.type for r in rows if r.type})
    crumbs, bl = _crumbs([("DaraUstaz", "/"), ("Материалдар", "/katalog"), (name, f"/katalog/{slug}"), (f"{grade}-сынып", None)])
    pager = "" if pages < 2 else '<div class="pager">' + "".join(
        f"<b>{p}</b>" if p == page else f'<a href="/katalog/{slug}/{grade}{"" if p == 1 else f"?page={p}"}">{p}</a>'
        for p in range(1, pages + 1)) + "</div>"
    sfx = "" if page == 1 else f" — {page}-бет"
    body = f"""{crumbs}<h1>{escape(name)}, {grade}-сынып — дайын материалдар{sfx}</h1>
<p class="lead">{escape(name)} {grade}-сынып: {n} материал — {escape(", ".join(types[:6]).lower() or "ойындар мен тапсырмалар")}.
{grade}-сыныпқа ҚМЖ, БЖБ/ТЖБ және тестті DaraUstaz ЖИ-мен 1 минутта жасауға болады.</p>
{_list_html(rows)}{pager}
<div class="cta"><a class="btn" href="/app/#/aitool/lesson_plan">{grade}-сыныпқа ҚМЖ жасау</a>
<a class="btn ghost" href="/app/#/aitool/sor">БЖБ жасау</a><a class="btn ghost" href="/app/#/aitool/test">Тест жасау</a></div>"""
    path = f"/katalog/{slug}/{grade}" + ("" if page == 1 else f"?page={page}")
    return _page(f"{name} {grade}-сынып — материалдар, ойындар, квиз{sfx} | DaraUstaz",
                 f"{name} {grade}-сынып: {n} дайын материал мұғалімге — дидактикалық ойындар, квиз, анимация, презентация. "
                 f"{grade}-сыныпқа ҚМЖ мен БЖБ-ны ЖИ-мен жасау.", path, body, [bl])


@router.get("/m/{cid}", response_class=HTMLResponse)
def material(cid: int, db: Session = Depends(get_db)):
    c = db.get(Card, cid)
    if not c or db.get(CardIssue, cid):
        raise HTTPException(404)
    names = _subjects(db)
    slugs = list(db.scalars(select(CardPlatformSubject.slug).where(CardPlatformSubject.card_id == cid)))
    subj = next((s for s in slugs if s in names), None)
    typ = db.scalar(select(LibWindow.name).where(LibWindow.id == c.window_id)) if c.window_id else None
    topic = db.scalar(select(CardTopic.topic).where(CardTopic.id == c.topic_id)) if c.topic_id else None
    title = (c.name or "").strip() or "Материал"
    sname = names.get(subj) if subj else None
    desc_raw = (c.description or "").strip()
    useful = desc_raw if len(desc_raw) >= 25 and desc_raw.lower() != title.lower() else ""
    tags = [x for x in (typ, sname, _grade(c.grade) if c.grade else None, f"{c.quarter}-тоқсан" if c.quarter else None,
                        topic) if x]
    path = [("DaraUstaz", "/"), ("Материалдар", "/katalog")]
    if subj:
        path.append((sname, f"/katalog/{subj}"))
        if c.grade and (_counts(db).get(subj) or {}).get(c.grade):
            path.append((f"{c.grade}-сынып", f"/katalog/{subj}/{c.grade}"))
    path.append((title, None))
    crumbs, bl = _crumbs(path)
    img = _abs(c.img1_url)
    related = _items(db, [CardPlatformSubject.slug == subj, Card.id == CardPlatformSubject.card_id, Card.id != cid,
                          *([Card.grade == c.grade] if c.grade else [])], 12) if subj else []
    what = f"{(typ or 'Материал')}" + (f" · {sname}" if sname else "") + (f" · {_grade(c.grade)}" if c.grade else "")
    lead = useful or (f"{what}. Сабақта бірден қолдануға болатын дайын материал"
                      + (f" — тақырып: «{topic}»" if topic else "") + ".")
    body = f"""{crumbs}<article class="card"><h1>{escape(title)}</h1>
<div class="meta">{''.join(f'<span>{escape(x)}</span>' for x in tags)}</div>
{f'<img class="prev" src="{escape(img)}" alt="{escape(title)}" loading="lazy">' if img else ''}
<p>{escape(lead)}</p>
<div class="cta"><a class="btn" href="/app/#/material/{cid}">Материалды ашу</a>
<a class="btn ghost" href="/app/#register">Тегін тіркелу</a></div></article>
{f'<h2>Ұқсас материалдар</h2>{_list_html(related)}' if related else ''}"""
    ld = {"@context": "https://schema.org", "@type": "LearningResource", "name": title, "url": f"{SITE}/m/{cid}",
          "inLanguage": "kk", "learningResourceType": typ or "Material", "isAccessibleForFree": False,
          "provider": {"@type": "Organization", "name": "DaraUstaz", "url": SITE + "/"},
          **({"educationalLevel": _grade(c.grade)} if c.grade else {}),
          **({"about": sname} if sname else {}), **({"image": img} if img else {}),
          **({"description": useful} if useful else {})}
    seo_title = f"{title} — {what} | DaraUstaz"
    return _page(seo_title, f"{title}: {lead} Мұғалімге арналған DaraUstaz каталогынан.", f"/m/{cid}", body,
                 [bl, ld], image=img)


@router.get("/robots.txt", response_class=PlainTextResponse)
def robots():
    return PlainTextResponse(f"""User-agent: *
Allow: /
Disallow: /api/
Disallow: /app/
Disallow: /present
Disallow: /game
Disallow: /g/
Disallow: /s/
Disallow: /t/

Sitemap: {SITE}/sitemap.xml
""", headers=CACHE)


@router.get("/sitemap.xml")
def sitemap(db: Session = Depends(get_db)):
    """Все страницы: главная, каталог, предмет, предмет+класс (с номерами страниц) и материалы (до 45 000)."""
    names, counts = _subjects(db), _counts(db)
    urls = [(f"{SITE}/", "1.0"), (f"{SITE}/katalog", "0.9")]
    for slug, grades in counts.items():
        if slug not in names:
            continue
        urls.append((f"{SITE}/katalog/{slug}", "0.8"))
        for g, n in grades.items():
            if g:
                urls.append((f"{SITE}/katalog/{slug}/{g}", "0.7"))
                urls += [(f"{SITE}/katalog/{slug}/{g}?page={p}", "0.4") for p in range(2, (n + PER_PAGE - 1) // PER_PAGE + 1)]
    urls += [(f"{SITE}/m/{i}", "0.5") for i in db.scalars(select(Card.id).where(_ok()).order_by(Card.id.desc()).limit(45000))]
    body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"<url><loc>{escape(u)}</loc><priority>{p}</priority></url>\n" for u, p in urls) + "</urlset>\n"
    return Response(body, media_type="application/xml", headers=CACHE)
