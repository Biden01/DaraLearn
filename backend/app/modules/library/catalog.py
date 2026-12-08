"""Каталог материалов: фасеты (предмет платформы, ступень, тип), поиск, карточка, избранное, свои материалы.

Список и фасеты открыты гостям (только названия, описания и превью — без файлов): по ним находят
материалы поисковики. Файл и ссылка — только после входа (см. GET /cards/{id}).
"""
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import and_, delete, exists, func, insert, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.library import access
from app.modules.library.deps import can_edit, ensure_edit, file_url, remove_file, save_upload, teacher
from app.modules.library.models import (Card, CardIssue, CardPlatformSubject, CardTopic, LibSubject, LibWindow,
                                        card_favorites, card_subject)
from app.modules.school.models import User

router = APIRouter(prefix="/library", tags=["library"])

Level = Literal["preschool", "primary", "basic", "senior"]
Lang = Literal["kk", "ru"]
LEVELS = ("preschool", "primary", "basic", "senior")
ALL = "all"  # фасет «для всех предметов»

# Материалы пришли из старого Ustaz без пометки языка. Отдельных казахских букв (ә, ғ, қ, ң, ө,
# ұ, ү, һ, і) в русском алфавите нет — по ним и отличаем казахский текст от русского.
_KK_LETTERS = "[ӘәҒғҚқҢңӨөҰұҮүҺһІі]"
_CYRILLIC = "[А-Яа-яЁё]"


def _has_lang(lang: str):
    has_kk = or_(Card.name.op("~")(_KK_LETTERS), Card.description.op("~")(_KK_LETTERS))
    if lang == "kk":
        return has_kk
    has_cyr = or_(Card.name.op("~")(_CYRILLIC), Card.description.op("~")(_CYRILLIC))
    return and_(~has_kk, has_cyr)


def _conditions(subject, level, type_id, q, grade=None, lang=None, skip: str | None = None) -> list:
    """Фильтры; skip — фасет, чьи счётчики считаем (его собственный фильтр не применяем)."""
    cond = [Card.id.not_in(select(CardIssue.card_id))]
    if subject and skip != "subject":
        if subject == ALL:
            cond.append(Card.for_all_subjects.is_(True))
        else:
            cond.append(exists().where(CardPlatformSubject.card_id == Card.id, CardPlatformSubject.slug == subject))
    if level and skip != "level":
        cond.append(Card.level == level)
    if type_id is not None and skip != "type":
        cond.append(Card.window_id == type_id)
    if grade is not None and skip != "grade":
        cond.append(Card.grade == grade)
    if lang and skip != "lang":
        cond.append(_has_lang(lang))
    if q and q.strip():
        like = f"%{q.strip()}%"
        cond.append(or_(Card.name.ilike(like), Card.description.ilike(like),
                        Card.topic_id.in_(select(CardTopic.id).where(CardTopic.topic.ilike(like)))))
    return cond


def _fav_count():
    return (select(func.count()).select_from(card_favorites)
            .where(card_favorites.c.card_id == Card.id).scalar_subquery())


def _brief(rows, slugs: dict[int, list[str]]) -> list[dict]:
    return [{"id": r.id, "name": r.name, "description": r.description, "grade": r.grade, "level": r.level,
             "image": file_url(r.img1_url), "type_id": r.window_id, "type": r.window_name, "topic": r.topic,
             "subjects": slugs.get(r.id, []), "for_all_subjects": r.for_all_subjects} for r in rows]


def _list(db: Session, cond, order, skip: int, limit: int) -> dict:
    total = db.scalar(select(func.count()).select_from(Card).where(cond))
    rows = db.execute(
        select(Card.id, Card.name, Card.description, Card.grade, Card.level, Card.img1_url, Card.window_id,
               LibWindow.name.label("window_name"), CardTopic.topic.label("topic"), Card.for_all_subjects)
        .outerjoin(LibWindow, LibWindow.id == Card.window_id)
        .outerjoin(CardTopic, CardTopic.id == Card.topic_id)
        .where(cond).order_by(*order).offset(skip).limit(limit)).all()
    ids = [r.id for r in rows]
    slugs: dict[int, list[str]] = {i: [] for i in ids}
    if ids:
        for cid, slug in db.execute(select(CardPlatformSubject.card_id, CardPlatformSubject.slug)
                                    .where(CardPlatformSubject.card_id.in_(ids)).order_by(CardPlatformSubject.slug)):
            slugs[cid].append(slug)
    return {"total": total, "items": _brief(rows, slugs)}


@router.get("/cards")
def cards(subject: str | None = Query(None, max_length=50), level: Level | None = None,
          type_id: int | None = None, grade: int | None = Query(None, ge=0, le=12),
          lang: Lang | None = None, q: str | None = Query(None, max_length=120),
          sort: Literal["new", "popular"] = "new",
          skip: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=60), db: Session = Depends(get_db)) -> dict:
    cond = and_(*_conditions(subject, level, type_id, q, grade, lang))
    order = ((_fav_count().desc(), Card.id.desc()) if sort == "popular"
             else (Card.created_at.desc().nulls_last(), Card.id.desc()))
    return _list(db, cond, order, skip, limit)


@router.get("/facets")
def facets(subject: str | None = Query(None, max_length=50), level: Level | None = None,
           type_id: int | None = None, grade: int | None = Query(None, ge=0, le=12),
           lang: Lang | None = None, q: str | None = Query(None, max_length=120), db: Session = Depends(get_db)) -> dict:
    """Счётчики фильтров: каждый фасет учитывает остальные выбранные фильтры, но не себя."""
    def where(skip=None):
        return and_(*_conditions(subject, level, type_id, q, grade, lang, skip))

    total = db.scalar(select(func.count()).select_from(Card).where(where()))
    sc = where("subject")
    subj = db.execute(select(CardPlatformSubject.slug, func.count()).join(Card, Card.id == CardPlatformSubject.card_id)
                      .where(sc).group_by(CardPlatformSubject.slug).order_by(func.count().desc())).all()
    all_n = db.scalar(select(func.count()).select_from(Card).where(sc, Card.for_all_subjects.is_(True)))
    lev = dict(db.execute(select(Card.level, func.count()).where(where("level"), Card.level.is_not(None))
                          .group_by(Card.level)).all())
    types = db.execute(select(LibWindow.id, LibWindow.name, func.count()).join(Card, Card.window_id == LibWindow.id)
                       .where(where("type")).group_by(LibWindow.id, LibWindow.name)
                       .order_by(func.count().desc())).all()
    grades = db.execute(select(Card.grade, func.count()).where(where("grade"), Card.grade.is_not(None))
                        .group_by(Card.grade).order_by(Card.grade)).all()
    lc = where("lang")
    langs = {k: db.scalar(select(func.count()).select_from(Card).where(lc, _has_lang(k))) for k in ("kk", "ru")}
    return {
        "total": total,
        "subjects": [{"key": s, "count": n} for s, n in subj] + ([{"key": ALL, "count": all_n}] if all_n else []),
        "levels": [{"key": k, "count": lev[k]} for k in LEVELS if k in lev],
        "types": [{"key": i, "name": name, "count": n} for i, name, n in types],
        "grades": [{"key": g, "count": n} for g, n in grades],
        "langs": [{"key": k, "count": n} for k, n in langs.items() if n],
    }


@router.get("/types")
def types(db: Session = Depends(get_db)) -> list[dict]:
    """Типы материалов (для формы «добавить материал»)."""
    return [{"id": w.id, "name": w.name} for w in db.scalars(select(LibWindow).order_by(LibWindow.name))]


def _get(db: Session, card_id: int) -> Card:
    card = db.get(Card, card_id)
    if not card:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return card


def _is_fav(db: Session, user_id: int, card_id: int) -> bool:
    return bool(db.scalar(select(func.count()).select_from(card_favorites).where(
        card_favorites.c.user_id == user_id, card_favorites.c.card_id == card_id)))


def _detail(db: Session, card: Card, user: User | None) -> dict:
    slugs = list(db.scalars(select(CardPlatformSubject.slug).where(CardPlatformSubject.card_id == card.id)))
    out = {
        "id": card.id, "name": card.name, "description": card.description, "grade": card.grade,
        "quarter": card.quarter, "level": card.level, "type_id": card.window_id,
        "type": card.window.name if card.window else None, "topic": card.topic.topic if card.topic else None,
        "subjects": slugs, "for_all_subjects": card.for_all_subjects,
        "images": [file_url(u) for u in (card.img1_url, card.img2_url, card.img3_url, card.img4_url, card.img5_url) if u],
        "favorites": db.scalar(select(func.count()).select_from(card_favorites)
                               .where(card_favorites.c.card_id == card.id)),
        "created_at": card.created_at.isoformat() if card.created_at else None,
        "broken": bool(db.get(CardIssue, card.id)),
    }
    if user is not None:
        out.update({
            "file": file_url(card.file_path), "url": card.url, "iframe": bool(card.iframe),
            "video": card.video1_url or file_url(card.video1_file_path),
            "favorite": _is_fav(db, user.id, card.id), "can_edit": can_edit(user, card.author_id),
        })
    return out


@router.get("/cards/{card_id}/preview")
def card_preview(card_id: int, db: Session = Depends(get_db)) -> dict:
    """Для гостей и поисковиков: без файла и ссылки."""
    from app.modules.library.publish import card_extra
    c = _get(db, card_id)
    return {**_detail(db, c, None), **card_extra(db, c, None)}


@router.get("/cards/{card_id}")
def card(card_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    c = _get(db, card_id)
    out = _detail(db, c, user)
    out["access"] = access.open_material(db, user, "card", c.id, owner_id=c.author_id)
    from app.modules.library.publish import card_extra
    out.update(card_extra(db, c, user))
    return out


@router.put("/cards/{card_id}/favorite")
def favorite(card_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    _get(db, card_id)
    if not _is_fav(db, user.id, card_id):
        db.execute(insert(card_favorites).values(user_id=user.id, card_id=card_id))
        db.commit()
    return {"favorite": True}


@router.delete("/cards/{card_id}/favorite")
def unfavorite(card_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    db.execute(delete(card_favorites).where(card_favorites.c.user_id == user.id, card_favorites.c.card_id == card_id))
    db.commit()
    return {"favorite": False}


@router.get("/favorites")
def favorites(skip: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=60),
              user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    cond = Card.id.in_(select(card_favorites.c.card_id).where(card_favorites.c.user_id == user.id))
    return _list(db, cond, (Card.id.desc(),), skip, limit)


@router.get("/mine")
def mine(skip: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=60),
         user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    return _list(db, Card.author_id == user.id, (Card.id.desc(),), skip, limit)


def _set_subjects(db: Session, card: Card, slugs: list[str]) -> None:
    """Предметы платформы для своего материала (slug из public.subjects)."""
    db.execute(delete(CardPlatformSubject).where(CardPlatformSubject.card_id == card.id))
    for slug in dict.fromkeys(s.strip() for s in slugs if s.strip()):
        db.add(CardPlatformSubject(card_id=card.id, slug=slug[:50]))
    # старый код предмета библиотеки — для обратной совместимости со старым сервисом до переключения
    codes = list(db.scalars(select(LibSubject).where(LibSubject.platform_slug.in_(slugs), LibSubject.is_level.is_(False))))
    card.subjects = codes[:1]


@router.post("/cards", status_code=status.HTTP_201_CREATED)
def create_card(name: str = Form(..., min_length=2, max_length=500), description: str = Form("", max_length=5000),
                type_id: int | None = Form(None), grade: int | None = Form(None, ge=0, le=12),
                level: Level | None = Form(None), subjects: str = Form("", max_length=500),
                url: str = Form("", max_length=500), file: UploadFile | None = File(None),
                image: UploadFile | None = File(None),
                user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Свой материал: файл (pdf/doc/ppt/xls) или ссылка; subjects — slug'и предметов через запятую."""
    if not file and not url.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "file_or_url")
    if url.strip() and not url.strip().startswith(("http://", "https://")):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "url")
    if type_id is not None and not db.get(LibWindow, type_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "type")
    card = Card(author_id=user.id, name=name.strip(), description=description.strip() or None, window_id=type_id,
                grade=grade, level=level, url=url.strip() or None, iframe=True)
    if file:
        card.file_path = save_upload(file, "documents")[0]
    if image:
        card.img1_url = save_upload(image, "images")[0]
    db.add(card)
    db.flush()
    _set_subjects(db, card, subjects.split(","))
    db.commit()
    return _detail(db, card, user)


@router.patch("/cards/{card_id}")
def update_card(card_id: int, body: dict, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    card = _get(db, card_id)
    ensure_edit(user, card.author_id)
    if "name" in body:
        name = str(body["name"] or "").strip()
        if len(name) < 2:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "name")
        card.name = name[:500]
    if "description" in body:
        card.description = (str(body["description"] or "").strip() or None)
    if "grade" in body:
        card.grade = int(body["grade"]) if body["grade"] not in (None, "") else None
    if "level" in body:
        if body["level"] not in (None, *LEVELS):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "level")
        card.level = body["level"]
    if "type_id" in body:
        card.window_id = body["type_id"]
    if "subjects" in body and isinstance(body["subjects"], list):
        _set_subjects(db, card, [str(s) for s in body["subjects"]])
    db.commit()
    return _detail(db, card, user)


@router.delete("/cards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_card(card_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    card = _get(db, card_id)
    ensure_edit(user, card.author_id)
    paths = (card.file_path, card.img1_url)
    db.execute(delete(card_subject).where(card_subject.c.card_id == card.id))
    db.delete(card)
    db.commit()
    for p in paths:
        remove_file(p)
