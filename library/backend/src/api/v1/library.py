"""DaraUstaz: единая библиотека материалов с фасетами — предмет платформы, ступень, тип материала.

Таксономию считает maintenance/build_taxonomy.sql (cards.level, cards.for_all_subjects,
card_platform_subject). Старые эндпоинты /cards/* работают как раньше; этот — для новой
страницы «Кітапхана / Библиотека».
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_db
from src.models.card import Card, CardIssue, CardPlatformSubject, CardTopic, card_favorites, card_subject
from src.models.subject import Subject, Window

router = APIRouter(prefix="/library", tags=["library"])

Level = Literal["preschool", "primary", "basic", "senior"]
ALL = "all"  # фасет «для всех предметов»


class LibraryCard(BaseModel):
    id: int
    name: str
    description: str | None
    grade: int | None
    level: str | None
    img1_url: str | None
    window_id: int | None
    window_name: str | None
    topic: str | None
    subject_code: str | None  # код предмета Ustaz — для ссылки на страницу материала
    subjects: list[str]  # предметы платформы
    for_all_subjects: bool


class LibraryPage(BaseModel):
    items: list[LibraryCard]
    total: int


class FacetCount(BaseModel):
    key: str
    count: int
    name: str | None = None


class LibraryFacets(BaseModel):
    total: int
    subjects: list[FacetCount]
    levels: list[FacetCount]
    types: list[FacetCount]


def _conditions(subject: str | None, level: str | None, window_id: int | None, q: str | None,
                skip_facet: str | None = None) -> list:
    """Фильтры; skip_facet — не применять фильтр того фасета, чьи счётчики считаем."""
    cond = [Card.id.not_in(select(CardIssue.card_id))]
    if subject and skip_facet != "subject":
        if subject == ALL:
            cond.append(Card.for_all_subjects.is_(True))
        else:
            cond.append(exists().where(CardPlatformSubject.card_id == Card.id, CardPlatformSubject.slug == subject))
    if level and skip_facet != "level":
        cond.append(Card.level == level)
    if window_id is not None and skip_facet != "type":
        cond.append(Card.window_id == window_id)
    if q:
        like = f"%{q.strip()}%"
        cond.append(or_(Card.name.ilike(like), Card.description.ilike(like),
                        Card.topic_id.in_(select(CardTopic.id).where(CardTopic.topic.ilike(like)))))
    return cond


@router.get("/cards", response_model=LibraryPage)
async def library_cards(
    subject: str | None = Query(None, max_length=50, description="slug предмета платформы или 'all'"),
    level: Level | None = None,
    window_id: int | None = None,
    q: str | None = Query(None, max_length=120),
    sort: Literal["new", "popular"] = "new",
    skip: int = Query(0, ge=0),
    limit: int = Query(24, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
) -> LibraryPage:
    cond = and_(*_conditions(subject, level, window_id, q))
    total = (await db.execute(select(func.count()).select_from(Card).where(cond))).scalar_one()

    fav = select(func.count()).select_from(card_favorites).where(card_favorites.c.card_id == Card.id).scalar_subquery()
    order = (fav.desc(), Card.id.desc()) if sort == "popular" else (Card.created_at.desc().nulls_last(), Card.id.desc())
    rows = (await db.execute(
        select(Card.id, Card.name, Card.description, Card.grade, Card.level, Card.img1_url, Card.window_id,
               Window.name.label("window_name"), CardTopic.topic.label("topic"), Card.for_all_subjects)
        .outerjoin(Window, Window.id == Card.window_id)
        .outerjoin(CardTopic, CardTopic.id == Card.topic_id)
        .where(cond).order_by(*order).offset(skip).limit(limit)
    )).all()
    ids = [r.id for r in rows]

    slugs: dict[int, list[str]] = {i: [] for i in ids}
    codes: dict[int, str] = {}
    if ids:
        for card_id, slug in (await db.execute(
                select(CardPlatformSubject.card_id, CardPlatformSubject.slug)
                .where(CardPlatformSubject.card_id.in_(ids)).order_by(CardPlatformSubject.slug))).all():
            slugs[card_id].append(slug)
        for card_id, code in (await db.execute(
                select(card_subject.c.card_id, func.min(Subject.code))
                .join(Subject, Subject.id == card_subject.c.subject_id)
                .where(card_subject.c.card_id.in_(ids)).group_by(card_subject.c.card_id))).all():
            codes[card_id] = code

    return LibraryPage(total=total, items=[
        LibraryCard(id=r.id, name=r.name, description=r.description, grade=r.grade, level=r.level,
                    img1_url=r.img1_url, window_id=r.window_id, window_name=r.window_name, topic=r.topic,
                    subject_code=codes.get(r.id), subjects=slugs.get(r.id, []), for_all_subjects=r.for_all_subjects)
        for r in rows
    ])


@router.get("/facets", response_model=LibraryFacets)
async def library_facets(
    subject: str | None = Query(None, max_length=50),
    level: Level | None = None,
    window_id: int | None = None,
    q: str | None = Query(None, max_length=120),
    db: AsyncSession = Depends(get_db),
) -> LibraryFacets:
    """Счётчики для фильтров: каждый фасет учитывает остальные выбранные фильтры, но не себя."""
    total = (await db.execute(select(func.count()).select_from(Card)
                              .where(and_(*_conditions(subject, level, window_id, q))))).scalar_one()

    sc = and_(*_conditions(subject, level, window_id, q, skip_facet="subject"))
    subj = (await db.execute(
        select(CardPlatformSubject.slug, func.count())
        .join(Card, Card.id == CardPlatformSubject.card_id).where(sc)
        .group_by(CardPlatformSubject.slug).order_by(func.count().desc()))).all()
    all_count = (await db.execute(select(func.count()).select_from(Card)
                                  .where(sc, Card.for_all_subjects.is_(True)))).scalar_one()

    lc = and_(*_conditions(subject, level, window_id, q, skip_facet="level"))
    lev = (await db.execute(select(Card.level, func.count()).where(lc, Card.level.is_not(None))
                            .group_by(Card.level))).all()

    tc = and_(*_conditions(subject, level, window_id, q, skip_facet="type"))
    types = (await db.execute(
        select(Window.id, Window.name, func.count()).join(Card, Card.window_id == Window.id).where(tc)
        .group_by(Window.id, Window.name).order_by(func.count().desc()))).all()

    order = {"preschool": 0, "primary": 1, "basic": 2, "senior": 3}
    return LibraryFacets(
        total=total,
        subjects=[FacetCount(key=s, count=n) for s, n in subj] + ([FacetCount(key=ALL, count=all_count)] if all_count else []),
        levels=sorted((FacetCount(key=k, count=n) for k, n in lev), key=lambda f: order.get(f.key, 9)),
        types=[FacetCount(key=str(i), name=name, count=n) for i, name, n in types],
    )
