from sqlalchemy import func, select, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.models.card import Card, CardIssue, CardTopic, card_subject
from src.models.subject import Subject, InstitutionType, Window
from src.schemas.card import CardCreate, CardUpdate, CardTopicCreate, CardTopicUpdate


# CardTopic CRUD
async def get_card_topics(
    db: AsyncSession, skip: int = 0, limit: int = 100
) -> list[dict]:
    """Get root card topics with their children hierarchy"""
    # First, get all topics
    result = await db.execute(select(CardTopic))
    all_topics = list(result.scalars().all())

    # Convert to dict to avoid SQLAlchemy relationship loading
    topics_dict = {}
    for topic in all_topics:
        topics_dict[topic.id] = {
            'id': topic.id,
            'topic': topic.topic,
            'parent_topic_id': topic.parent_topic_id,
            'created_at': topic.created_at,
            'children': []
        }

    # Build hierarchy
    for topic_id, topic_data in topics_dict.items():
        parent_id = topic_data['parent_topic_id']
        if parent_id and parent_id in topics_dict:
            topics_dict[parent_id]['children'].append(topic_data)

    # Get root topics and apply pagination
    root_topics = [t for t in topics_dict.values() if t['parent_topic_id'] is None]
    return root_topics[skip:skip+limit]


async def get_card_topic_by_id(db: AsyncSession, topic_id: int) -> dict | None:
    """Тақырыпты ұрпақтарымен бірге қайтарады.

    Бұрын мұнда ORM нысаны қайтарылатын, ал жауап схемасында `children`
    өрісі бар. Ол қатынас алдын ала жүктелмегендіктен, сериялау кезінде
    жалқау жүктеу басталып, asyncpg астында сұраным 500-мен құлайтын.

    Тізім эндпоинті бұл мәселені сөздік құрастыру арқылы шешкен -
    осында да сол тәсілді қолданамыз, сонда екі жауап бірдей пішінде
    болады.
    """
    rows = (await db.execute(select(CardTopic))).scalars().all()
    by_id = {
        t.id: {
            "id": t.id,
            "topic": t.topic,
            "parent_topic_id": t.parent_topic_id,
            "created_at": t.created_at,
            "children": [],
        }
        for t in rows
    }
    if topic_id not in by_id:
        return None
    for node in by_id.values():
        parent = node["parent_topic_id"]
        if parent and parent in by_id:
            by_id[parent]["children"].append(node)
    return by_id[topic_id]


async def get_card_topic_by_name(db: AsyncSession, topic: str) -> CardTopic | None:
    """Get card topic by name"""
    result = await db.execute(select(CardTopic).where(CardTopic.topic == topic))
    return result.scalar_one_or_none()


async def create_card_topic(
    db: AsyncSession, topic_data: CardTopicCreate
) -> CardTopic:
    """Create new card topic"""
    topic = CardTopic(**topic_data.model_dump())
    db.add(topic)
    await db.commit()
    await db.refresh(topic)
    return topic


async def update_card_topic(
    db: AsyncSession, topic_id: int, topic_data: CardTopicUpdate
) -> CardTopic | None:
    """Update card topic"""
    topic = await get_card_topic_by_id(db, topic_id)
    if not topic:
        return None

    update_data = topic_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(topic, field, value)

    await db.commit()
    await db.refresh(topic)
    return topic


async def delete_card_topic(db: AsyncSession, topic_id: int) -> bool:
    """Delete card topic"""
    topic = await get_card_topic_by_id(db, topic_id)
    if not topic:
        return False

    await db.delete(topic)
    await db.commit()
    return True


# Card CRUD
async def get_cards(
    db: AsyncSession,
    skip: int = 0,
    limit: int = 100,
    grade: int | None = None,
    quarter: int | None = None,
    subject_id: int | None = None,
    institution_type_id: int | None = None,
    topic_id: int | None = None,
    window_id: int | None = None,
    author_id: int | None = None,
    include_broken: bool = False,
) -> list[Card]:
    """Get cards with optional filters"""
    query = select(Card).options(
        selectinload(Card.topic),
        selectinload(Card.subjects).selectinload(Subject.institution_types),
        # Window.template-ті де жүктеу МІНДЕТТІ: WindowResponse схемасы оны
        # оқиды, ал async сессияда lazy-load MissingGreenlet қатесін береді.
        selectinload(Card.subjects)
        .selectinload(Subject.windows)
        .selectinload(Window.template),
        selectinload(Card.institution_types),
        selectinload(Card.window),
        selectinload(Card.author),
        selectinload(Card.favorites),
    )

    # Apply filters
    filters = []
    if grade is not None:
        filters.append(Card.grade == grade)
    if quarter is not None:
        filters.append(Card.quarter == quarter)
    if topic_id is not None:
        filters.append(Card.topic_id == topic_id)
    if window_id is not None:
        filters.append(Card.window_id == window_id)
    if author_id is not None:
        filters.append(Card.author_id == author_id)

    if filters:
        query = query.where(and_(*filters))

    # Many-to-many filters
    if subject_id is not None:
        query = query.join(Card.subjects).where(Subject.id == subject_id)
    if institution_type_id is not None:
        query = query.join(Card.institution_types).where(
            InstitutionType.id == institution_type_id
        )

    if not include_broken:
        query = exclude_broken(query)

    query = query.offset(skip).limit(limit).order_by(Card.created_at.desc())

    result = await db.execute(query)
    return list(result.unique().scalars().all())


def exclude_broken(stmt):
    """Файлы жоқ/мазмұнсыз карточкаларды каталогтан шығарады.

    Белгілер card_issues кестесінде тұрады; оны әкімші қайта сканерлей алады.
    """
    return stmt.where(Card.id.not_in(select(CardIssue.card_id)))


CARD_LOAD_OPTIONS = (
    selectinload(Card.topic),
    selectinload(Card.window),
    selectinload(Card.author),
    selectinload(Card.favorites),
)


async def get_card_sections(
    db: AsyncSession,
    subject_id: int,
    per_section: int = 8,
    topic_id: int | None = None,
    grade: int | None = None,
    quarter: int | None = None,
) -> list[dict]:
    """Пәндегі материалдарды бөлім (window) бойынша топтап қайтарады.

    Бөлімдер тізімі subject_window байланысынан емес, нақты карточкалардан
    құрылады: байланысы жоқ бөлімдегі материал да жоғалып қалмайды.

    Екі сұрау: (1) бөлім бойынша санау, (2) әр бөлімнен per_section
    карточканың id-ін window-функциямен алу. Бөлім санына тәуелді N+1
    сұрау болмайды.
    """
    extra_filters = []
    if topic_id is not None:
        extra_filters.append(Card.topic_id == topic_id)
    if grade is not None:
        extra_filters.append(Card.grade == grade)
    if quarter is not None:
        extra_filters.append(Card.quarter == quarter)

    def with_subject(stmt):
        stmt = stmt.join(card_subject, card_subject.c.card_id == Card.id).where(
            card_subject.c.subject_id == subject_id
        )
        if extra_filters:
            stmt = stmt.where(and_(*extra_filters))
        return exclude_broken(stmt)

    # 1) бөлім бойынша жалпы сан
    counts_result = await db.execute(
        with_subject(select(Card.window_id, func.count(Card.id)))
        .group_by(Card.window_id)
    )
    totals = {window_id: int(count) for window_id, count in counts_result.all()}
    if not totals:
        return []

    # 2) әр бөлімнен ең жаңа per_section карточка
    ranked = (
        with_subject(
            select(
                Card.id.label("card_id"),
                Card.window_id.label("window_id"),
                func.row_number()
                .over(
                    partition_by=Card.window_id,
                    order_by=(Card.created_at.desc(), Card.id.desc()),
                )
                .label("rn"),
            )
        )
    ).subquery()

    top_ids_result = await db.execute(
        select(ranked.c.card_id).where(ranked.c.rn <= per_section)
    )
    top_ids = [row[0] for row in top_ids_result.all()]

    cards_by_window: dict[int | None, list[Card]] = {}
    if top_ids:
        cards_result = await db.execute(
            select(Card)
            .options(*CARD_LOAD_OPTIONS)
            .where(Card.id.in_(top_ids))
            .order_by(Card.created_at.desc(), Card.id.desc())
        )
        for card in cards_result.unique().scalars().all():
            cards_by_window.setdefault(card.window_id, []).append(card)

    # бөлім атауларын бір сұрауда алу
    window_ids = [w for w in totals if w is not None]
    names: dict[int, str] = {}
    if window_ids:
        windows_result = await db.execute(
            select(Window.id, Window.name).where(Window.id.in_(window_ids))
        )
        names = {wid: name for wid, name in windows_result.all()}

    sections = [
        {
            "window_id": window_id,
            "window_name": names.get(window_id) if window_id is not None else None,
            "total": total,
            "cards": cards_by_window.get(window_id, []),
        }
        for window_id, total in totals.items()
    ]
    # Көбі бар бөлім жоғарыда; UI қажет болса өз тәртібіне қояды
    sections.sort(key=lambda s: (-s["total"], s["window_id"] or 0))
    return sections


async def get_card_filters(db: AsyncSession, subject_id: int) -> list[dict]:
    """Пәндегі (сынып, тоқсан, тақырып) комбинацияларын санымен қайтарады."""
    result = await db.execute(
        select(
            Card.grade,
            Card.quarter,
            Card.topic_id,
            CardTopic.topic,
            func.count(Card.id),
        )
        .join(card_subject, card_subject.c.card_id == Card.id)
        .join(CardTopic, CardTopic.id == Card.topic_id, isouter=True)
        .where(card_subject.c.subject_id == subject_id)
        .where(Card.id.not_in(select(CardIssue.card_id)))
        .group_by(Card.grade, Card.quarter, Card.topic_id, CardTopic.topic)
        .order_by(Card.grade, Card.quarter, CardTopic.topic)
    )

    return [
        {
            "grade": grade,
            "quarter": quarter,
            "topic_id": topic_id,
            "topic": topic,
            "count": int(count),
        }
        for grade, quarter, topic_id, topic, count in result.all()
    ]


async def get_card_by_id(db: AsyncSession, card_id: int) -> Card | None:
    """Get card by ID with all relationships"""
    result = await db.execute(
        select(Card)
        .where(Card.id == card_id)
        .options(
            selectinload(Card.topic),
            selectinload(Card.subjects).selectinload(Subject.institution_types),
            # Window.template-ті де жүктеу МІНДЕТТІ: WindowResponse схемасы оны
        # оқиды, ал async сессияда lazy-load MissingGreenlet қатесін береді.
        selectinload(Card.subjects)
        .selectinload(Subject.windows)
        .selectinload(Window.template),
            selectinload(Card.institution_types),
            selectinload(Card.window),
            selectinload(Card.author),
            selectinload(Card.favorites),
        )
    )
    return result.scalar_one_or_none()


async def create_card(db: AsyncSession, card_data: CardCreate, author_id: int) -> Card:
    """Create new card"""
    # Extract many-to-many IDs
    subject_ids = card_data.subject_ids
    institution_type_ids = card_data.institution_type_ids

    # Create card without many-to-many fields
    card_dict = card_data.model_dump(exclude={"subject_ids", "institution_type_ids"})
    card = Card(**card_dict, author_id=author_id)

    # Add subjects
    if subject_ids:
        subjects = await db.execute(select(Subject).where(Subject.id.in_(subject_ids)))
        card.subjects = list(subjects.scalars().all())

    # Add institution types
    if institution_type_ids:
        institution_types = await db.execute(
            select(InstitutionType).where(InstitutionType.id.in_(institution_type_ids))
        )
        card.institution_types = list(institution_types.scalars().all())

    db.add(card)
    await db.commit()
    await db.refresh(card)
    # Return card with all relationships loaded
    return await get_card_by_id(db, card.id)


async def update_card(
    db: AsyncSession, card_id: int, card_data: CardUpdate
) -> Card | None:
    """Update card"""
    card = await get_card_by_id(db, card_id)
    if not card:
        return None

    update_data = card_data.model_dump(exclude_unset=True)

    # Handle many-to-many updates
    subject_ids = update_data.pop("subject_ids", None)
    institution_type_ids = update_data.pop("institution_type_ids", None)

    # Update scalar fields
    for field, value in update_data.items():
        setattr(card, field, value)

    # Update subjects
    if subject_ids is not None:
        subjects = await db.execute(select(Subject).where(Subject.id.in_(subject_ids)))
        card.subjects = list(subjects.scalars().all())

    # Update institution types
    if institution_type_ids is not None:
        institution_types = await db.execute(
            select(InstitutionType).where(InstitutionType.id.in_(institution_type_ids))
        )
        card.institution_types = list(institution_types.scalars().all())

    await db.commit()
    await db.refresh(card)
    # Return card with all relationships loaded
    return await get_card_by_id(db, card.id)


async def delete_card(db: AsyncSession, card_id: int) -> bool:
    """Delete card"""
    card = await get_card_by_id(db, card_id)
    if not card:
        return False

    await db.delete(card)
    await db.commit()
    return True


async def toggle_favorite(db: AsyncSession, card_id: int, user_id: int) -> Card | None:
    """Add or remove card from user favorites"""
    from src.models.user import User

    card = await get_card_by_id(db, card_id)
    if not card:
        return None

    # Get user
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        return None

    # Toggle favorite
    if user in card.favorites:
        card.favorites.remove(user)
    else:
        card.favorites.append(user)

    await db.commit()
    await db.refresh(card)
    return card


async def get_user_favorites(
    db: AsyncSession, user_id: int, skip: int = 0, limit: int = 100
) -> list[Card]:
    """Get user's favorite cards"""
    from src.models.user import User

    # Жауап схемасы әр карточканың `favorites_count` пен `topic` өрісін
    # сұрайды, ал олар қатынас арқылы келеді. Тек `favorite_cards` жүктелсе,
    # сериялау кезінде жалқау жүктеу басталып, asyncpg астында сұраным
    # 500-мен құлайды - бұл таңдаулысы бар бірінші қолданушыда бірден
    # білінеді, бос тізімде байқалмайды.
    result = await db.execute(
        select(User)
        .where(User.id == user_id)
        .options(
            selectinload(User.favorite_cards).selectinload(Card.favorites),
            selectinload(User.favorite_cards).selectinload(Card.topic),
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        return []

    # Return paginated favorites
    return user.favorite_cards[skip : skip + limit]


# Autocomplete / Suggestions
async def get_topic_suggestions(db: AsyncSession, query: str, limit: int = 10) -> list[str]:
    """Get topic suggestions based on search query"""
    if not query or len(query) < 2:
        return []

    result = await db.execute(
        select(CardTopic.topic)
        .where(CardTopic.topic.ilike(f"%{query}%"))
        .order_by(CardTopic.topic)
        .distinct()
        .limit(limit)
    )
    return list(result.scalars().all())


async def get_name_suggestions(db: AsyncSession, query: str, limit: int = 10) -> list[str]:
    """Get card name suggestions based on search query"""
    if not query:
        # Return popular names if no query
        result = await db.execute(
            select(Card.name)
            .distinct()
            .limit(limit)
        )
    else:
        result = await db.execute(
            select(Card.name)
            .where(Card.name.ilike(f"%{query}%"))
            .order_by(Card.name)
            .distinct()
            .limit(limit)
        )
    return list(result.scalars().all())


async def get_description_suggestions(db: AsyncSession, query: str, limit: int = 10) -> list[str]:
    """Get card description suggestions based on search query"""
    from sqlalchemy import and_

    if not query:
        result = await db.execute(
            select(Card.description)
            .where(
                and_(
                    Card.description.isnot(None),
                    Card.description != ""
                )
            )
            .distinct()
            .limit(limit)
        )
    else:
        result = await db.execute(
            select(Card.description)
            .where(
                and_(
                    Card.description.isnot(None),
                    Card.description != "",
                    Card.description.ilike(f"%{query}%")
                )
            )
            .order_by(Card.description)
            .distinct()
            .limit(limit)
        )
    return [d for d in result.scalars().all() if d]


async def search_suggestions(db: AsyncSession, query: str, limit: int = 15) -> list[dict]:
    """
    Smart search suggestions across multiple fields.
    Returns list of dicts with: text, type, label
    """
    from src.models.user import User

    if not query or len(query) < 2:
        return []

    suggestions = []
    query_lower = query.lower()

    # Check for author search prefix
    if query_lower.startswith("автор:") or query_lower.startswith("author:"):
        author_query = query.split(":", 1)[1].strip()
        if author_query:
            result = await db.execute(
                select(User.name)
                .join(Card, Card.author_id == User.id)
                .where(User.name.ilike(f"%{author_query}%"))
                .distinct()
                .limit(10)
            )
            for author_name in result.scalars().all():
                suggestions.append({
                    "text": f"автор: {author_name}",
                    "type": "author",
                    "label": f"Автор: {author_name}"
                })
        return suggestions

    # Priority 1: Card names
    names_result = await db.execute(
        select(Card.name)
        .where(Card.name.ilike(f"%{query}%"))
        .order_by(Card.name)
        .distinct()
        .limit(5)
    )
    for name in names_result.scalars().all():
        suggestions.append({
            "text": name,
            "type": "name",
            "label": f"Атауы: {name}"
        })

    # Priority 2: Topics
    topics_result = await db.execute(
        select(CardTopic.topic)
        .join(Card, Card.topic_id == CardTopic.id)
        .where(CardTopic.topic.ilike(f"%{query}%"))
        .order_by(CardTopic.topic)
        .distinct()
        .limit(4)
    )
    for topic in topics_result.scalars().all():
        suggestions.append({
            "text": topic,
            "type": "topic",
            "label": f"Тақырып: {topic}"
        })

    # Priority 3: Subjects
    subjects_result = await db.execute(
        select(Subject.name)
        .join(Card.subjects)
        .where(Subject.name.ilike(f"%{query}%"))
        .distinct()
        .limit(3)
    )
    for subject in subjects_result.scalars().all():
        suggestions.append({
            "text": subject,
            "type": "subject",
            "label": f"Пән: {subject}"
        })

    # Priority 4: Authors
    authors_result = await db.execute(
        select(User.name)
        .join(Card, Card.author_id == User.id)
        .where(User.name.ilike(f"%{query}%"))
        .distinct()
        .limit(2)
    )
    for author_name in authors_result.scalars().all():
        suggestions.append({
            "text": f"автор: {author_name}",
            "type": "author",
            "label": f"Автор: {author_name}"
        })

    # Priority 5: Descriptions (less important)
    desc_result = await db.execute(
        select(Card.description)
        .where(
            and_(
                Card.description.isnot(None),
                Card.description != "",
                Card.description.ilike(f"%{query}%")
            )
        )
        .order_by(Card.description)
        .distinct()
        .limit(2)
    )
    for desc in desc_result.scalars().all():
        if desc:
            display_desc = desc[:50] + "..." if len(desc) > 50 else desc
            suggestions.append({
                "text": desc,
                "type": "description",
                "label": f"Сипаттама: {display_desc}"
            })

    return suggestions[:limit]
