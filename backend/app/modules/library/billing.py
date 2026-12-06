"""Тариф DaraUstaz: подписка и пакеты кредитов оформляются через менеджера в WhatsApp.

Онлайн-оплаты нет (прежний поток Kaspi с кодом платежа убран 06.12.2026): учитель пишет менеджеру колл-центра,
после оплаты менеджер (модератор библиотеки) начисляет месяцы подписки и/или кредиты в админке — admin_grant.
Старые записи library.payments остаются в базе как история.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import current_user
from app.modules.library import access
from app.modules.library.deps import is_moderator, teacher
from app.modules.library.models import PlatformSubscription
from app.modules.school.models import User
from app.modules.school.router import audit

router = APIRouter(prefix="/library/billing", tags=["library"])

MONTHS = (1, 3, 6, 12)
DISCOUNT = {1: 0, 3: 5, 6: 10, 12: 20}  # % скидки за срок


def price(product: str, months: int = 1) -> int:
    if product == "subscription":
        return round(settings.library_price_month * months * (100 - DISCOUNT[months]) / 100)
    return settings.library_credit_packs[product][1]


_STATS: dict = {}


@router.get("/plans")
def plans(db: Session = Depends(get_db)) -> dict:
    """Публично, для лендинга: тарифы, цены действий ИИ, WhatsApp менеджера и счётчики (кэш 10 минут)."""
    import time

    from sqlalchemy import func, select

    from app.modules.library.models import Card
    if time.time() - _STATS.get("at", 0) > 600:
        _STATS.update(at=time.time(), materials=db.scalar(select(func.count()).select_from(Card)) or 0,
                      teachers=db.scalar(select(func.count()).select_from(User).where(User.role == "teacher")) or 0)
    return {
        "price_month": settings.library_price_month,
        "subscription": [{"months": m, "price": price("subscription", m), "discount": DISCOUNT[m]} for m in MONTHS],
        "free_views": settings.library_free_views, "welcome_credits": settings.library_welcome_credits,
        "month_credits": settings.library_month_credits,
        "packs": [{"code": k, "credits": c, "price": p} for k, (c, p) in settings.library_credit_packs.items()],
        "costs": settings.library_ai_costs, "whatsapp": settings.whatsapp_phone,
        "materials": _STATS["materials"], "teachers": _STATS["teachers"],
    }


@router.get("/me")
def me(user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Всё для экрана «Подписка и кредиты»: план, баланс, лимиты, цены и WhatsApp менеджера."""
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
        "whatsapp": settings.whatsapp_phone,
    }


# ---------- менеджер (модератор библиотеки)

def moderator(user: User = Depends(current_user)) -> User:
    if not is_moderator(user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    return user


METHODS = ("kaspi", "transfer", "cash", "free")


class GrantIn(BaseModel):
    user_id: int
    months: int = Field(0, ge=0, le=24)
    credits: int = Field(0, ge=0, le=100000)
    paid: int = Field(0, ge=0, le=10_000_000)  # сколько заплатил, ₸ (0 — бесплатно: пробный период, компенсация)
    method: str = Field("kaspi", pattern="^(kaspi|transfer|cash|free)$")
    note: str | None = Field(None, max_length=200)


@router.post("/admin/grant")
def admin_grant(body: GrantIn, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Начислить месяцы подписки и/или кредиты: после оплаты через менеджера, пробный период, компенсация."""
    target = db.get(User, body.user_id)
    if not target:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if not body.months and not body.credits:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "nothing")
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
    audit(db, user, "library.grant", "user", target.id, months=body.months, credits=body.credits,
          paid=body.paid if body.method != "free" else 0, method=body.method, note=body.note)
    db.commit()
    sub = access.subscription(db, target.id)
    return {"user_id": target.id, "end_date": sub.end_date.isoformat() if sub else None,
            "credits": access.balance(db, target)}


class RevokeIn(BaseModel):
    user_id: int
    note: str | None = Field(None, max_length=200)


@router.post("/admin/revoke")
def admin_revoke(body: RevokeIn, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Отключить подписку (ошибка менеджера, возврат денег): заканчивается вчерашним днём."""
    sub = access.subscription(db, body.user_id)
    if not sub or sub.end_date < access.today():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no_subscription")
    old = sub.end_date
    sub.end_date = access.today() - timedelta(days=1)
    audit(db, user, "library.revoke", "user", body.user_id, was=old.isoformat(), note=body.note)
    db.commit()
    return {"user_id": body.user_id, "end_date": sub.end_date.isoformat()}
