"""Оплата DaraUstaz через Kaspi (вручную): подписка и пакеты кредитов.

Поток: учитель создаёт счёт (код UZxxxxxx) → платит в Kaspi с кодом в комментарии → «Я оплатил» →
модератор подтверждает в админке → подписка продлевается / кредиты начисляются.
"""
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import current_user
from app.modules.library import access
from app.modules.library.deps import is_moderator, teacher
from app.modules.library.models import Payment, PlatformSubscription
from app.modules.school.models import User

router = APIRouter(prefix="/library/billing", tags=["library"])

MONTHS = (1, 3, 6, 12)
DISCOUNT = {1: 0, 3: 5, 6: 10, 12: 20}  # % скидки за срок
MAX_OPEN = 5
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # без 0/O/1/I


def price(product: str, months: int = 1) -> int:
    if product == "subscription":
        return round(settings.library_price_month * months * (100 - DISCOUNT[months]) / 100)
    return settings.library_credit_packs[product][1]


def _out(p: Payment) -> dict:
    return {"id": p.id, "product": p.product, "months": p.months, "amount": p.amount, "status": p.status,
            "reference": p.reference, "created_at": p.created_at.isoformat() if p.created_at else None,
            "paid_at": p.paid_at.isoformat() if p.paid_at else None, "note": p.note}


@router.get("/me")
def me(user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Всё для экрана «Подписка и кредиты»: план, баланс, лимиты, цены, реквизиты Kaspi."""
    sub = access.subscription(db, user.id)
    active = bool(sub and sub.end_date >= access.today())
    return {
        "paywall": settings.library_paywall,
        "unlimited": access.unlimited(user),
        "subscription": {"active": active, "end_date": sub.end_date.isoformat() if sub else None},
        "credits": access.balance(db, user),
        "views": {"used": access.views_used(db, user.id), "limit": settings.library_free_views,
                  "unlimited": active or access.unlimited(user)},
        "prices": {
            "subscription": [{"months": m, "amount": price("subscription", m), "discount": DISCOUNT[m]} for m in MONTHS],
            "packs": [{"product": k, "credits": c, "amount": a} for k, (c, a) in settings.library_credit_packs.items()],
            "month_credits": settings.library_month_credits, "welcome_credits": settings.library_welcome_credits,
        },
        "costs": settings.library_ai_costs,
        "kaspi": {"link": settings.kaspi_pay_link, "phone": settings.kaspi_phone, "recipient": settings.kaspi_recipient},
    }


class PaymentIn(BaseModel):
    product: str = Field("subscription", max_length=30)
    months: int = 1


@router.post("/payments", status_code=status.HTTP_201_CREATED)
def create_payment(body: PaymentIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    if body.product == "subscription":
        if body.months not in MONTHS:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "months")
        months = body.months
    elif body.product in settings.library_credit_packs:
        if not access.subscribed(db, user):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "subscription_first")
        months = 0
    else:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "product")
    open_q = select(Payment).where(Payment.user_id == user.id, Payment.status.in_([Payment.PENDING, Payment.AWAITING]))
    same = db.scalar(open_q.where(Payment.product == body.product, Payment.months == months))
    if same:
        return _out(same)  # тот же счёт, не плодим
    if db.scalar(select(func.count()).select_from(open_q.subquery())) >= MAX_OPEN:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "too_many_open")
    while True:
        ref = "UZ" + "".join(secrets.choice(ALPHABET) for _ in range(6))
        if not db.scalar(select(Payment.id).where(Payment.reference == ref)):
            break
    p = Payment(user_id=user.id, product=body.product, months=months, amount=price(body.product, months or 1),
                reference=ref, provider="kaspi_manual", status=Payment.PENDING)
    db.add(p)
    db.commit()
    return _out(p)


@router.get("/payments")
def my_payments(user: User = Depends(teacher), db: Session = Depends(get_db)) -> list[dict]:
    return [_out(p) for p in db.scalars(select(Payment).where(Payment.user_id == user.id)
                                        .order_by(Payment.id.desc()).limit(50))]


def _mine(db: Session, user: User, pid: int) -> Payment:
    p = db.get(Payment, pid)
    if not p or p.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return p


class ClaimIn(BaseModel):
    note: str | None = Field(None, max_length=500)


@router.post("/payments/{pid}/claim")
def claim(pid: int, body: ClaimIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """«Я оплатил»: счёт уходит на проверку модератору."""
    p = _mine(db, user, pid)
    if p.status == Payment.PENDING:
        p.status, p.claimed_at = Payment.AWAITING, datetime.now(timezone.utc)
        p.note = (body.note or "").strip() or p.note
        db.commit()
    return _out(p)


@router.post("/payments/{pid}/cancel")
def cancel(pid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    p = _mine(db, user, pid)
    if p.status not in (Payment.PENDING, Payment.AWAITING):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "status")
    p.status = Payment.CANCELLED
    db.commit()
    return _out(p)


# ---------- модератор

def moderator(user: User = Depends(current_user)) -> User:
    if not is_moderator(user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    return user


def mark_paid(db: Session, p: Payment, by: int | None) -> None:
    """Подтвердить платёж (повтор безопасен): подписка продлевается от конца текущей или с сегодня."""
    if p.status == Payment.PAID:
        return
    p.status, p.paid_at, p.confirmed_by_id = Payment.PAID, datetime.now(timezone.utc), by
    if p.product == "subscription":
        sub = access.subscription(db, p.user_id)
        today = access.today()
        if sub is None:
            db.add(PlatformSubscription(user_id=p.user_id, end_date=access.add_months(today, p.months)))
        else:
            sub.end_date = access.add_months(max(sub.end_date, today), p.months)
    else:
        credits = settings.library_credit_packs.get(p.product, (0, 0))[0]
        access.grant(db, p.user_id, credits, "pack", f"payment:{p.id}")
    db.commit()


@router.get("/admin/payments")
def admin_payments(status_: str | None = Query(None, alias="status"), q: str | None = Query(None, max_length=60),
                   user: User = Depends(moderator), db: Session = Depends(get_db)) -> list[dict]:
    stmt = select(Payment, User).join(User, User.id == Payment.user_id)
    if status_:
        stmt = stmt.where(Payment.status == status_)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(Payment.reference.ilike(like) | User.name.ilike(like) | User.phone.ilike(like)
                          | User.email.ilike(like))
    rows = db.execute(stmt.order_by(Payment.id.desc()).limit(200)).all()
    return [{**_out(p), "user": {"id": u.id, "name": u.name, "phone": u.phone, "email": u.email}} for p, u in rows]


@router.post("/admin/payments/{pid}/confirm")
def admin_confirm(pid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    p = db.get(Payment, pid)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if p.status in (Payment.REJECTED, Payment.CANCELLED):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "status")
    mark_paid(db, p, user.id)
    return _out(p)


@router.post("/admin/payments/{pid}/reject")
def admin_reject(pid: int, body: ClaimIn, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    p = db.get(Payment, pid)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if p.status == Payment.PAID:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "status")
    p.status, p.note, p.confirmed_by_id = Payment.REJECTED, (body.note or p.note), user.id
    db.commit()
    return _out(p)


class GrantIn(BaseModel):
    user_id: int
    months: int = Field(0, ge=0, le=24)
    credits: int = Field(0, ge=0, le=100000)
    note: str | None = Field(None, max_length=200)


@router.post("/admin/grant")
def admin_grant(body: GrantIn, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Подарить месяцы подписки и/или кредиты (пробный период, компенсация, школа-партнёр)."""
    target = db.get(User, body.user_id)
    if not target:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
    if body.months:
        sub = access.subscription(db, target.id)
        today = access.today()
        if sub is None:
            db.add(PlatformSubscription(user_id=target.id, end_date=access.add_months(today, body.months)))
        else:
            sub.end_date = access.add_months(max(sub.end_date, today), body.months)
    if body.credits:
        access.grant(db, target.id, body.credits, "grant", f"grant:{user.id}:{stamp}")
    db.commit()
    sub = access.subscription(db, target.id)
    return {"user_id": target.id, "end_date": sub.end_date.isoformat() if sub else None,
            "credits": access.balance(db, target)}
