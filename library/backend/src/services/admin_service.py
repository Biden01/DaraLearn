"""Сервис админ-панели (CRM).

Все запросы только на чтение агрегатов + управление пользователями и
подписками. Тяжёлые JOIN-ы специально разбиты на отдельные запросы:
страница пользователей маленькая (<= 100 строк), поэтому подписки к ней
подтягиваются одним дополнительным запросом и собираются в Python - это
читается проще, чем коррелированные подзапросы, и не мешает индексам.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Select, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.ai_chat import ChatConversation
from src.models.card import Card
from src.models.qmj import QMJ
from src.models.subject import InstitutionType, Subject
from src.models.subscription import Subscribe
from src.models.teaching_materials import TeachingMaterial
from src.models.test import Test
from src.models.user import PasswordResetRequest, User
from src.schemas.admin import (
    AdminStats,
    AdminSubscriptionItem,
    AdminUserActivity,
    AdminUserListItem,
    ContentCounts,
    DailyPoint,
    NamedCount,
)

USER_SORTS = {
    "created_desc": User.created_at.desc(),
    "created_asc": User.created_at.asc(),
    "name_asc": User.name.asc(),
    "name_desc": User.name.desc(),
}

# Отчёты смотрят из Казахстана: "сегодня" и дни графика считаем по
# местному времени, иначе 5 часов регистраций попадают в "вчера".
LOCAL_TZ = ZoneInfo("Asia/Almaty")


def local_today() -> date:
    """Сегодняшняя дата по местному времени (не по UTC контейнера)."""
    return datetime.now(LOCAL_TZ).date()


async def _scalar(db: AsyncSession, stmt: Select) -> int:
    result = await db.execute(stmt)
    return int(result.scalar() or 0)


async def _count(db: AsyncSession, model, *conditions) -> int:
    stmt = select(func.count()).select_from(model)
    if model is User:
        conditions = (User.in_library(), *conditions)  # ученики и родители платформы в CRM не видны
    if conditions:
        stmt = stmt.where(*conditions)
    return await _scalar(db, stmt)


# ------------------------------------------------------------------ stats
async def get_stats(db: AsyncSession, days: int = 30) -> AdminStats:
    now = datetime.now(LOCAL_TZ)
    today = now.date()

    users_total = await _count(db, User)
    users_active = await _count(db, User, User.is_active.is_(True))
    users_verified = await _count(db, User, User.is_verified.is_(True))
    users_admins = await _count(
        db, User, or_(User.is_admin.is_(True), User.is_superuser.is_(True))
    )

    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)  # местная полночь
    users_new_today = await _count(db, User, User.created_at >= day_start)
    users_new_7d = await _count(db, User, User.created_at >= now - timedelta(days=7))
    users_new_30d = await _count(db, User, User.created_at >= now - timedelta(days=30))

    subscriptions_total = await _count(db, Subscribe)
    subscriptions_active = await _count(db, Subscribe, Subscribe.end_date >= today)
    subscriptions_expiring_7d = await _count(
        db,
        Subscribe,
        Subscribe.end_date >= today,
        Subscribe.end_date <= today + timedelta(days=7),
    )
    subscriptions_expired = subscriptions_total - subscriptions_active

    users_with_active_subscription = await _scalar(
        db,
        select(func.count(func.distinct(Subscribe.user_id))).where(
            Subscribe.end_date >= today
        ),
    )

    password_resets_pending = await _count(
        db, PasswordResetRequest, PasswordResetRequest.status == "pending"
    )

    content = ContentCounts(
        cards=await _count(db, Card),
        qmj=await _count(db, QMJ),
        tests=await _count(db, Test),
    )

    # Регистрации по дням за последние `days` дней (дни без регистраций
    # добиваются нулями, чтобы график не "прыгал").
    since = now - timedelta(days=days - 1)
    # timezone(zone, timestamptz) -> местное время (PostgreSQL)
    local_day = func.date(func.timezone("Asia/Almaty", User.created_at))
    rows = await db.execute(
        select(local_day.label("day"), func.count().label("count"))
        .where(User.created_at >= since)
        .group_by(local_day)
        .order_by(local_day)
    )
    counts: dict[date, int] = {}
    for day, count in rows.all():
        # datetime - подкласс date, поэтому datetime сначала сводим к date
        if isinstance(day, datetime):
            day_value = day.date()
        elif isinstance(day, date):
            day_value = day
        else:
            day_value = datetime.fromisoformat(str(day)).date()
        counts[day_value] = int(count)

    registrations_daily = []
    for offset in range(days - 1, -1, -1):
        day_value = today - timedelta(days=offset)
        registrations_daily.append(
            DailyPoint(day=day_value, count=counts.get(day_value, 0))
        )

    by_subject = await db.execute(
        select(Subject.id, Subject.name, func.count(Subscribe.id))
        .join(Subscribe, Subscribe.subject_id == Subject.id)
        .where(Subscribe.end_date >= today)
        .group_by(Subject.id, Subject.name)
        .order_by(func.count(Subscribe.id).desc())
        .limit(10)
    )
    subscriptions_by_subject = [
        NamedCount(id=subject_id, name=name, count=int(count))
        for subject_id, name, count in by_subject.all()
    ]

    return AdminStats(
        users_total=users_total,
        users_active=users_active,
        users_verified=users_verified,
        users_admins=users_admins,
        users_new_today=users_new_today,
        users_new_7d=users_new_7d,
        users_new_30d=users_new_30d,
        subscriptions_total=subscriptions_total,
        subscriptions_active=subscriptions_active,
        subscriptions_expiring_7d=subscriptions_expiring_7d,
        subscriptions_expired=subscriptions_expired,
        users_with_active_subscription=users_with_active_subscription,
        password_resets_pending=password_resets_pending,
        content=content,
        registrations_daily=registrations_daily,
        subscriptions_by_subject=subscriptions_by_subject,
    )


# ------------------------------------------------------------------ users
def _apply_user_filters(
    stmt: Select,
    search: str | None,
    status: str | None,
    subscription: str | None,
) -> Select:
    stmt = stmt.where(User.in_library())
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.name.ilike(pattern),
                User.phone.ilike(pattern),
                User.iin.ilike(pattern),
            )
        )

    if status == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status == "blocked":
        stmt = stmt.where(User.is_active.is_(False))
    elif status == "verified":
        stmt = stmt.where(User.is_verified.is_(True))
    elif status == "unverified":
        stmt = stmt.where(User.is_verified.is_(False))
    elif status == "admin":
        stmt = stmt.where(or_(User.is_admin.is_(True), User.is_superuser.is_(True)))

    today = local_today()
    active_user_ids = select(Subscribe.user_id).where(Subscribe.end_date >= today)
    any_user_ids = select(Subscribe.user_id)

    if subscription == "active":
        stmt = stmt.where(User.id.in_(active_user_ids))
    elif subscription == "expired":
        stmt = stmt.where(User.id.in_(any_user_ids), User.id.not_in(active_user_ids))
    elif subscription == "none":
        stmt = stmt.where(User.id.not_in(any_user_ids))

    return stmt


async def _subscription_summary(
    db: AsyncSession, user_ids: list[int]
) -> dict[int, tuple[int, int, date | None]]:
    """user_id -> (всего подписок, активных, максимальная дата окончания)."""
    if not user_ids:
        return {}

    today = local_today()
    rows = await db.execute(
        select(Subscribe.user_id, Subscribe.end_date).where(
            Subscribe.user_id.in_(user_ids)
        )
    )

    summary: dict[int, tuple[int, int, date | None]] = {}
    for user_id, end_date in rows.all():
        total, active, latest = summary.get(user_id, (0, 0, None))
        total += 1
        if end_date and end_date >= today:
            active += 1
        if end_date and (latest is None or end_date > latest):
            latest = end_date
        summary[user_id] = (total, active, latest)

    return summary


async def list_users(
    db: AsyncSession,
    search: str | None = None,
    status: str | None = None,
    subscription: str | None = None,
    sort: str = "created_desc",
    skip: int = 0,
    limit: int = 25,
) -> tuple[list[AdminUserListItem], int]:
    total = await _scalar(
        db,
        _apply_user_filters(
            select(func.count()).select_from(User), search, status, subscription
        ),
    )

    stmt = _apply_user_filters(select(User), search, status, subscription)
    stmt = stmt.order_by(USER_SORTS.get(sort, USER_SORTS["created_desc"]))
    stmt = stmt.offset(skip).limit(limit)

    users = list((await db.execute(stmt)).scalars().all())
    summary = await _subscription_summary(db, [user.id for user in users])

    items = []
    for user in users:
        total_subs, active_subs, latest = summary.get(user.id, (0, 0, None))
        item = AdminUserListItem.model_validate(user)
        item.subscriptions_total = total_subs
        item.subscriptions_active = active_subs
        item.subscription_end_date = latest
        items.append(item)

    return items, total


async def get_user_summary(
    db: AsyncSession, user_id: int
) -> tuple[int, int, date | None]:
    """(всего подписок, активных, максимальная дата окончания) для одного пользователя."""
    summary = await _subscription_summary(db, [user_id])
    return summary.get(user_id, (0, 0, None))


async def get_user_activity(db: AsyncSession, user_id: int) -> AdminUserActivity:
    return AdminUserActivity(
        cards=await _count(db, Card, Card.author_id == user_id),
        qmj=await _count(db, QMJ, QMJ.author_id == user_id),
        tests=await _count(db, Test, Test.user_id == user_id),
        materials=await _count(
            db, TeachingMaterial, TeachingMaterial.user_id == user_id
        ),
        chats=await _count(db, ChatConversation, ChatConversation.user_id == user_id),
    )


# ------------------------------------------------------------------ subscriptions
def _to_subscription_item(
    subscription: Subscribe,
    user: User | None,
    subject: Subject | None,
    institution_type: InstitutionType | None,
) -> AdminSubscriptionItem:
    today = local_today()
    return AdminSubscriptionItem(
        id=subscription.id,
        user_id=subscription.user_id,
        user_name=user.name if user else None,
        user_phone=user.phone if user else None,
        user_iin=user.iin if user else None,
        subject_id=subscription.subject_id,
        subject_name=subject.name if subject else None,
        institution_type_id=subscription.institution_type_id,
        institution_type_name=institution_type.name if institution_type else None,
        end_date=subscription.end_date,
        is_active=subscription.end_date >= today,
        days_left=(subscription.end_date - today).days,
        created_at=subscription.created_at,
    )


async def list_subscriptions(
    db: AsyncSession,
    search: str | None = None,
    status: str | None = None,
    subject_id: int | None = None,
    user_id: int | None = None,
    skip: int = 0,
    limit: int = 25,
) -> tuple[list[AdminSubscriptionItem], int]:
    today = local_today()

    def apply_filters(stmt: Select) -> Select:
        if search:
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    User.name.ilike(pattern),
                    User.phone.ilike(pattern),
                    User.iin.ilike(pattern),
                )
            )
        if subject_id:
            stmt = stmt.where(Subscribe.subject_id == subject_id)
        if user_id:
            stmt = stmt.where(Subscribe.user_id == user_id)

        if status == "active":
            stmt = stmt.where(Subscribe.end_date >= today)
        elif status == "expiring":
            stmt = stmt.where(
                Subscribe.end_date >= today,
                Subscribe.end_date <= today + timedelta(days=30),
            )
        elif status == "expired":
            stmt = stmt.where(Subscribe.end_date < today)

        return stmt

    count_stmt = (
        select(func.count(Subscribe.id))
        .select_from(Subscribe)
        .join(User, User.id == Subscribe.user_id)
    )
    total = await _scalar(db, apply_filters(count_stmt))

    data_stmt = (
        select(Subscribe, User, Subject, InstitutionType)
        .select_from(Subscribe)
        .join(User, User.id == Subscribe.user_id)
        .join(Subject, Subject.id == Subscribe.subject_id, isouter=True)
        .join(
            InstitutionType,
            InstitutionType.id == Subscribe.institution_type_id,
            isouter=True,
        )
    )
    data_stmt = (
        apply_filters(data_stmt)
        .order_by(Subscribe.end_date.desc(), Subscribe.id.desc())
        .offset(skip)
        .limit(limit)
    )

    rows = (await db.execute(data_stmt)).all()
    items = [
        _to_subscription_item(subscription, user, subject, institution_type)
        for subscription, user, subject, institution_type in rows
    ]

    return items, total


async def get_subscription_item(
    db: AsyncSession, subscription: Subscribe
) -> AdminSubscriptionItem:
    user = (
        await db.execute(select(User).where(User.id == subscription.user_id))
    ).scalar_one_or_none()
    subject = (
        await db.execute(select(Subject).where(Subject.id == subscription.subject_id))
    ).scalar_one_or_none()
    institution_type = (
        await db.execute(
            select(InstitutionType).where(
                InstitutionType.id == subscription.institution_type_id
            )
        )
    ).scalar_one_or_none()

    return _to_subscription_item(subscription, user, subject, institution_type)


async def get_user_subscriptions(
    db: AsyncSession, user_id: int
) -> list[AdminSubscriptionItem]:
    items, _ = await list_subscriptions(db, user_id=user_id, skip=0, limit=100)
    return items
