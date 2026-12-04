import hashlib
import hmac
import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_superuser, get_current_user, get_db
from src.core.config import settings
from src.models.billing import Payment
from src.models.user import User
from src.schemas.billing import (
    AdminPaymentItem,
    AdminPaymentList,
    AdminReject,
    BillingConfig,
    KaspiWebhook,
    PaymentClaim,
    PaymentCreate,
    PaymentResponse,
    PlanOption,
    SubscriptionStatus,
)
from src.services import billing_service

router = APIRouter(prefix="/billing", tags=["billing"])


@router.get("/config", response_model=BillingConfig)
async def get_config():
    return BillingConfig(
        price_per_month=settings.SUBSCRIPTION_PRICE_KZT,
        options=[
            PlanOption(months=m, amount=billing_service.price_for(m))
            for m in billing_service.ALLOWED_MONTHS
        ],
        provider=settings.BILLING_PROVIDER,
        kaspi_pay_link=settings.KASPI_PAY_LINK,
        kaspi_phone=settings.KASPI_PHONE,
        kaspi_recipient=settings.KASPI_RECIPIENT,
        enforcement=settings.SUBSCRIPTION_ENFORCEMENT,
    )


@router.get("/me", response_model=SubscriptionStatus)
async def my_subscription(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    sub = await billing_service.get_subscription(db, user.id)
    if not sub:
        return SubscriptionStatus(is_active=False)
    return SubscriptionStatus(
        is_active=sub.is_active,
        end_date=sub.end_date,
        days_left=max((sub.end_date - date.today()).days, 0),
    )


@router.get("/payments", response_model=list[PaymentResponse])
async def my_payments(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Payment)
        .where(Payment.user_id == user.id)
        .order_by(Payment.created_at.desc())
        .limit(50)
    )
    return res.scalars().all()


@router.post("/payments", response_model=PaymentResponse, status_code=201)
async def create_payment(
    data: PaymentCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await billing_service.create_payment(db, user, data.months)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))


async def _own_payment(db: AsyncSession, payment_id: int, user: User) -> Payment:
    payment = await db.get(Payment, payment_id)
    if not payment or payment.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Платёж не найден")
    return payment


@router.post("/payments/{payment_id}/claim", response_model=PaymentResponse)
async def claim_payment(
    payment_id: int,
    data: PaymentClaim,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Пайдаланушы «Я оплатил» басты - әкімші растауын күтеді."""
    payment = await _own_payment(db, payment_id, user)
    if payment.status not in (Payment.STATUS_PENDING, Payment.STATUS_AWAITING):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Платёж уже обработан")
    return await billing_service.claim_payment(db, payment, data.note)


@router.post("/payments/{payment_id}/cancel", response_model=PaymentResponse)
async def cancel_payment(
    payment_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    payment = await _own_payment(db, payment_id, user)
    if payment.status != Payment.STATUS_PENDING:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Нельзя отменить")
    payment.status = Payment.STATUS_CANCELLED
    await db.commit()
    await db.refresh(payment)
    return payment


# ---------------------------------------------------------------- admin (CRM)
def _admin_item(payment: Payment, user: User) -> AdminPaymentItem:
    base = PaymentResponse.model_validate(payment).model_dump()
    return AdminPaymentItem(
        **base, user_id=user.id, user_name=user.name, user_phone=user.phone
    )


@router.get("/admin/payments", response_model=AdminPaymentList)
async def admin_payments(
    status_filter: str | None = Query(None, alias="status"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    stmt = select(Payment, User).join(User, User.id == Payment.user_id)
    count_stmt = select(func.count()).select_from(Payment)
    if status_filter:
        stmt = stmt.where(Payment.status == status_filter)
        count_stmt = count_stmt.where(Payment.status == status_filter)
    rows = (
        await db.execute(
            stmt.order_by(Payment.created_at.desc()).limit(limit).offset(offset)
        )
    ).all()
    total = await db.scalar(count_stmt) or 0
    return AdminPaymentList(
        items=[_admin_item(p, u) for p, u in rows], total=total
    )


@router.post("/admin/payments/{payment_id}/confirm", response_model=PaymentResponse)
async def admin_confirm(
    payment_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_superuser),
):
    payment = await db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Платёж не найден")
    if payment.status in (Payment.STATUS_REJECTED, Payment.STATUS_CANCELLED):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Платёж закрыт")
    return await billing_service.mark_paid(db, payment, confirmed_by_id=admin.id)


@router.post("/admin/payments/{payment_id}/reject", response_model=PaymentResponse)
async def admin_reject(
    payment_id: int,
    data: AdminReject,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    payment = await db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Платёж не найден")
    if payment.status == Payment.STATUS_PAID:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Платёж уже оплачен")
    payment.status = Payment.STATUS_REJECTED
    if data.note:
        payment.note = data.note
    await db.commit()
    await db.refresh(payment)
    return payment


# ------------------------------------------------------------------- webhook
@router.post("/webhook/kaspi")
async def kaspi_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Kaspi/агрегатор төлем туралы хабарлайды. HMAC-SHA256 қолтаңбасымен қорғалған.

    Header: X-Signature = hex(HMAC_SHA256(KASPI_WEBHOOK_SECRET, raw body)).
    Secret бос болса - эндпоинт өшірулі.
    """
    secret = settings.KASPI_WEBHOOK_SECRET
    if not secret:
        raise HTTPException(status.HTTP_404_NOT_FOUND)

    raw = await request.body()
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    given = request.headers.get("X-Signature", "")
    if not hmac.compare_digest(expected, given):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Bad signature")

    try:
        event = KaspiWebhook(**json.loads(raw))
    except Exception:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Bad payload")

    res = await db.execute(select(Payment).where(Payment.reference == event.reference))
    payment = res.scalar_one_or_none()
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Unknown reference")
    if event.amount != payment.amount:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Amount mismatch")
    if event.status != "paid":
        return {"ok": True}
    if payment.status in (Payment.STATUS_REJECTED, Payment.STATUS_CANCELLED):
        return {"ok": True, "ignored": True}

    await billing_service.mark_paid(db, payment, external_id=event.external_id)
    return {"ok": True}
