"""Тариф DaraUstaz: подписка, кредиты ИИ, бесплатные открытия материалов.

Модель как у Higgsfield: бесплатно — каталог, N открытий в месяц и стартовые кредиты; подписка — открытия без
лимита и месячные кредиты (не переносятся на следующий месяц); пакеты кредитов — сверху, только подписчикам.
Пока settings.library_paywall выключен, ничего не блокируется и кредиты не списываются — но всё считается
(баланс, остаток бесплатных открытий видны учителю), чтобы включение прошло без сюрпризов.
"""
import calendar
from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.library.models import CreditEntry, MaterialView, PlatformSubscription


def today() -> date:
    return datetime.now(timezone.utc).date()


def month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def add_months(start: date, months: int) -> date:
    i = start.month - 1 + months
    y, m = start.year + i // 12, i % 12 + 1
    return date(y, m, min(start.day, calendar.monthrange(y, m)[1]))


def unlimited(user) -> bool:
    """Админы и модераторы библиотеки — без ограничений."""
    return user.role == "admin" or bool(getattr(user, "library_admin", False))


def subscription(db: Session, user_id: int) -> PlatformSubscription | None:
    return db.scalar(select(PlatformSubscription).where(PlatformSubscription.user_id == user_id))


def subscribed(db: Session, user) -> bool:
    sub = subscription(db, user.id)
    return bool(sub and sub.end_date >= today())


# ---------- кредиты

def _add(db: Session, user_id: int, bucket: str, delta: int, reason: str, key: str) -> bool:
    """Запись в журнал; повтор с тем же key ничего не делает. True — записано."""
    res = db.execute(pg_insert(CreditEntry).values(user_id=user_id, bucket=bucket, delta=delta, reason=reason,
                                                   key=key[:120], created_at=datetime.now(timezone.utc))
                     .on_conflict_do_nothing(index_elements=["user_id", "key"]))
    return res.rowcount == 1


def _bucket(db: Session, user_id: int, bucket: str) -> int:
    return db.scalar(select(func.coalesce(func.sum(CreditEntry.delta), 0))
                     .where(CreditEntry.user_id == user_id, CreditEntry.bucket == bucket)) or 0


def refresh(db: Session, user) -> None:
    """Стартовые кредиты (один раз) и месячные кредиты подписки: остаток прошлого месяца сгорает."""
    changed = _add(db, user.id, "extra", settings.library_welcome_credits, "welcome", "welcome")
    mk = month_key(today())
    if subscribed(db, user) and not db.scalar(select(CreditEntry.id).where(
            CreditEntry.user_id == user.id, CreditEntry.key == f"month:{mk}")):
        left = _bucket(db, user.id, "month")
        if left > 0:
            _add(db, user.id, "month", -left, "expire", f"expire:{mk}")
        _add(db, user.id, "month", settings.library_month_credits, "month", f"month:{mk}")
        changed = True
    if changed:
        db.commit()


def balance(db: Session, user) -> dict:
    refresh(db, user)
    m, e = _bucket(db, user.id, "month"), _bucket(db, user.id, "extra")
    return {"month": max(m, 0), "extra": max(e, 0), "total": max(m, 0) + max(e, 0)}


def grant(db: Session, user_id: int, credits: int, reason: str, key: str) -> bool:
    return _add(db, user_id, "extra", credits, reason, key)


def cost(feature: str) -> int:
    return settings.library_ai_costs.get(feature, 1)


def spend(db: Session, user, feature: str, ref: str) -> dict:
    """Списать кредиты ДО вызова ИИ (сначала месячные, потом остальные). ref — уникальный ключ действия.
    Нехватка → 402 {code, need, balance}. Если ИИ не ответил — refund(ref)."""
    need = cost(feature)
    if not settings.library_paywall or unlimited(user):
        return {"charged": 0, "cost": need}
    bal = balance(db, user)
    if bal["total"] < need:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, {
            "code": "no_credits", "need": need, "balance": bal["total"], "subscribed": subscribed(db, user)})
    from_month = min(bal["month"], need)
    if from_month:
        _add(db, user.id, "month", -from_month, f"spend:{feature}"[:40], f"spend:{ref}:m")
    if need - from_month:
        _add(db, user.id, "extra", -(need - from_month), f"spend:{feature}"[:40], f"spend:{ref}:e")
    db.commit()
    return {"charged": need, "cost": need}


def refund(db: Session, user, ref: str) -> None:
    """Вернуть списанное за действие ref (ИИ упал или вернул пустое)."""
    for suffix in ("m", "e"):
        e = db.scalar(select(CreditEntry).where(CreditEntry.user_id == user.id, CreditEntry.key == f"spend:{ref}:{suffix}"))
        if e:
            _add(db, user.id, e.bucket, -e.delta, "refund", f"refund:{ref}:{suffix}")
    db.commit()


# ---------- открытия материалов

def _month_start(d: date) -> date:
    return d.replace(day=1)


def views_used(db: Session, user_id: int) -> int:
    return db.scalar(select(func.count()).select_from(MaterialView).where(
        MaterialView.user_id == user_id, MaterialView.month == _month_start(today()))) or 0


def open_material(db: Session, user, kind: str, ref: int, owner_id: int | None = None) -> dict:
    """Учитель открывает материал (kind: card | qmj). Своё, подписка, админ — без счёта.
    Без подписки: N разных материалов в месяц, повторное открытие того же — бесплатно."""
    if owner_id == user.id or unlimited(user) or subscribed(db, user):
        return {"allowed": True, "limited": False}
    month = _month_start(today())
    seen = db.scalar(select(MaterialView.id).where(MaterialView.user_id == user.id, MaterialView.kind == kind,
                                                   MaterialView.ref == ref, MaterialView.month == month))
    used = views_used(db, user.id)
    limit = settings.library_free_views
    if not seen:
        if settings.library_paywall and used >= limit:
            raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, {"code": "views_limit", "limit": limit, "used": used})
        db.execute(pg_insert(MaterialView).values(user_id=user.id, kind=kind, ref=ref, month=month,
                                                  created_at=datetime.now(timezone.utc)).on_conflict_do_nothing())
        db.commit()
        used += 1
    return {"allowed": True, "limited": True, "used": used, "limit": limit}
