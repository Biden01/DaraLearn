import calendar
import secrets
from datetime import date, datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.models.billing import Payment, PlatformSubscription
from src.models.user import User

ALLOWED_MONTHS = (1, 3, 6, 12)
MAX_OPEN_PAYMENTS = 5
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # без 0/O/1/I


def add_months(start: date, months: int) -> date:
    month_index = start.month - 1 + months
    year = start.year + month_index // 12
    month = month_index % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def price_for(months: int) -> int:
    return settings.SUBSCRIPTION_PRICE_KZT * months


def _new_reference() -> str:
    return "UZ" + "".join(secrets.choice(_ALPHABET) for _ in range(6))


async def get_subscription(db: AsyncSession, user_id: int) -> PlatformSubscription | None:
    res = await db.execute(
        select(PlatformSubscription).where(PlatformSubscription.user_id == user_id)
    )
    return res.scalar_one_or_none()


async def has_active_access(db: AsyncSession, user: User) -> bool:
    """Жазылым бар ма (админдер үшін әрқашан иә)."""
    if user.is_admin or user.is_superuser:
        return True
    sub = await get_subscription(db, user.id)
    return bool(sub and sub.is_active)


async def create_payment(db: AsyncSession, user: User, months: int) -> Payment:
    if months not in ALLOWED_MONTHS:
        raise ValueError("Недопустимый срок подписки")

    # Бір пайдаланушыға бірдей ашық төлемді қайта пайдаланамыз
    res = await db.execute(
        select(Payment).where(
            Payment.user_id == user.id,
            Payment.months == months,
            Payment.status.in_([Payment.STATUS_PENDING, Payment.STATUS_AWAITING]),
        )
    )
    existing = res.scalars().first()
    if existing:
        return existing

    open_count = await db.scalar(
        select(func.count())
        .select_from(Payment)
        .where(
            Payment.user_id == user.id,
            Payment.status.in_([Payment.STATUS_PENDING, Payment.STATUS_AWAITING]),
        )
    )
    if (open_count or 0) >= MAX_OPEN_PAYMENTS:
        raise ValueError("Слишком много неоплаченных счетов, дождитесь проверки")

    payment = Payment(
        user_id=user.id,
        months=months,
        amount=price_for(months),
        provider=settings.BILLING_PROVIDER,
        reference=_new_reference(),
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)
    return payment


async def claim_payment(
    db: AsyncSession, payment: Payment, note: str | None
) -> Payment:
    if payment.status == Payment.STATUS_PENDING:
        payment.status = Payment.STATUS_AWAITING
        payment.claimed_at = datetime.now(timezone.utc)
        if note:
            payment.note = note
        await db.commit()
        await db.refresh(payment)
    return payment


async def mark_paid(
    db: AsyncSession,
    payment: Payment,
    confirmed_by_id: int | None = None,
    external_id: str | None = None,
) -> Payment:
    """Төлемді растап, жазылымды ұзартады. Қайта шақыру қауіпсіз (идемпотентті)."""
    if payment.status == Payment.STATUS_PAID:
        return payment

    payment.status = Payment.STATUS_PAID
    payment.paid_at = datetime.now(timezone.utc)
    payment.confirmed_by_id = confirmed_by_id
    if external_id:
        payment.external_id = external_id

    sub = await get_subscription(db, payment.user_id)
    today = date.today()
    if sub is None:
        sub = PlatformSubscription(
            user_id=payment.user_id, end_date=add_months(today, payment.months)
        )
        db.add(sub)
    else:
        # Белсенді болса - ағымдағы мерзімнің соңынан, әйтпесе бүгіннен
        base = sub.end_date if sub.end_date >= today else today
        sub.end_date = add_months(base, payment.months)

    await db.commit()
    await db.refresh(payment)
    return payment
