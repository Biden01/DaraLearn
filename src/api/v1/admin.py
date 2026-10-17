"""Админ-панель (CRM): статистика, пользователи, подписки.

Все роуты закрыты `get_current_superuser` (is_admin или is_superuser).
"""

import calendar
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_superuser, get_db
from src.models.subject import InstitutionType, Subject
from src.models.subscription import Subscribe
from src.models.user import User
from src.schemas.admin import (
    AdminStats,
    AdminSubscriptionCreate,
    AdminSubscriptionExtend,
    AdminSubscriptionItem,
    AdminSubscriptionListResponse,
    AdminSubscriptionUpdate,
    AdminUserDetail,
    AdminUserListResponse,
    AdminUserUpdate,
)
from src.services import admin_service

router = APIRouter()


def _add_months(start: date, months: int) -> date:
    """Прибавляет месяцы к дате без внешних зависимостей."""
    month_index = start.month - 1 + months
    year = start.year + month_index // 12
    month = month_index % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


async def _get_user_or_404(db: AsyncSession, user_id: int) -> User:
    user = (
        await db.execute(select(User).where(User.id == user_id))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не найден"
        )
    return user


async def _get_subscription_or_404(db: AsyncSession, subscription_id: int) -> Subscribe:
    subscription = (
        await db.execute(select(Subscribe).where(Subscribe.id == subscription_id))
    ).scalar_one_or_none()
    if not subscription:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Подписка не найдена"
        )
    return subscription


# ------------------------------------------------------------------ stats
@router.get("/stats", response_model=AdminStats)
async def get_stats(
    days: int = Query(30, ge=7, le=180),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    """Сводная статистика для дашборда."""
    return await admin_service.get_stats(db, days=days)


# ------------------------------------------------------------------ users
@router.get("/users", response_model=AdminUserListResponse)
async def list_users(
    search: str | None = Query(None, description="Имя, телефон или ИИН"),
    status_filter: str | None = Query(
        None,
        alias="status",
        description="active | blocked | verified | unverified | admin",
    ),
    subscription: str | None = Query(
        None, description="active | expired | none"
    ),
    sort: str = Query("created_desc"),
    skip: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    items, total = await admin_service.list_users(
        db,
        search=search,
        status=status_filter,
        subscription=subscription,
        sort=sort,
        skip=skip,
        limit=limit,
    )
    return AdminUserListResponse(items=items, total=total, skip=skip, limit=limit)


@router.get("/users/{user_id}", response_model=AdminUserDetail)
async def get_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    user = await _get_user_or_404(db, user_id)

    subs_total, subs_active, subs_latest = await admin_service.get_user_summary(
        db, user.id
    )

    return AdminUserDetail(
        id=user.id,
        iin=user.iin,
        name=user.name,
        phone=user.phone,
        is_active=user.is_active,
        is_verified=user.is_verified,
        is_admin=user.is_admin,
        is_superuser=user.is_superuser,
        created_at=user.created_at,
        updated_at=user.updated_at,
        # Эти колонки добавлены отдельной миграцией (принятие оферты).
        # Читаем мягко, чтобы эндпоинт работал и там, где её ещё нет.
        terms_accepted_at=getattr(user, "terms_accepted_at", None),
        terms_version=getattr(user, "terms_version", None),
        subscriptions_total=subs_total,
        subscriptions_active=subs_active,
        subscription_end_date=subs_latest,
        activity=await admin_service.get_user_activity(db, user.id),
        subscriptions=await admin_service.get_user_subscriptions(db, user.id),
    )


@router.patch("/users/{user_id}", response_model=AdminUserDetail)
async def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_superuser),
):
    """Блокировка/разблокировка, подтверждение телефона, выдача прав админа."""
    user = await _get_user_or_404(db, user_id)

    if user.id == current_user.id and (
        payload.is_active is False or payload.is_admin is False
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя снять права или заблокировать самого себя",
        )

    if payload.is_admin is not None and not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Права администратора может менять только суперпользователь",
        )

    if user.is_superuser and not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Изменять суперпользователя может только суперпользователь",
        )

    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.is_verified is not None:
        user.is_verified = payload.is_verified
    if payload.is_admin is not None:
        user.is_admin = payload.is_admin

    await db.commit()
    await db.refresh(user)

    return await get_user(user_id=user.id, db=db, _=current_user)


# ------------------------------------------------------------------ subscriptions
@router.get("/subscriptions", response_model=AdminSubscriptionListResponse)
async def list_subscriptions(
    search: str | None = Query(None, description="Имя, телефон или ИИН"),
    status_filter: str | None = Query(
        None, alias="status", description="active | expiring | expired"
    ),
    subject_id: int | None = Query(None),
    user_id: int | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    items, total = await admin_service.list_subscriptions(
        db,
        search=search,
        status=status_filter,
        subject_id=subject_id,
        user_id=user_id,
        skip=skip,
        limit=limit,
    )
    return AdminSubscriptionListResponse(
        items=items, total=total, skip=skip, limit=limit
    )


@router.post(
    "/subscriptions",
    response_model=AdminSubscriptionItem,
    status_code=status.HTTP_201_CREATED,
)
async def create_subscription(
    payload: AdminSubscriptionCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    await _get_user_or_404(db, payload.user_id)

    subject = (
        await db.execute(select(Subject).where(Subject.id == payload.subject_id))
    ).scalar_one_or_none()
    if not subject:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Предмет не найден"
        )

    institution_type = (
        await db.execute(
            select(InstitutionType).where(
                InstitutionType.id == payload.institution_type_id
            )
        )
    ).scalar_one_or_none()
    if not institution_type:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Тип учреждения не найден"
        )

    # Повторная выдача той же подписки = продление существующей записи,
    # иначе у пользователя копятся дубликаты по одному предмету.
    existing = (
        await db.execute(
            select(Subscribe).where(
                Subscribe.user_id == payload.user_id,
                Subscribe.subject_id == payload.subject_id,
                Subscribe.institution_type_id == payload.institution_type_id,
            )
        )
    ).scalar_one_or_none()

    if existing:
        existing.end_date = max(existing.end_date, payload.end_date)
        subscription = existing
    else:
        subscription = Subscribe(
            user_id=payload.user_id,
            subject_id=payload.subject_id,
            institution_type_id=payload.institution_type_id,
            end_date=payload.end_date,
        )
        db.add(subscription)

    await db.commit()
    await db.refresh(subscription)

    return await admin_service.get_subscription_item(db, subscription)


@router.patch("/subscriptions/{subscription_id}", response_model=AdminSubscriptionItem)
async def update_subscription(
    subscription_id: int,
    payload: AdminSubscriptionUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    subscription = await _get_subscription_or_404(db, subscription_id)

    if payload.end_date is not None:
        subscription.end_date = payload.end_date
    if payload.subject_id is not None:
        subscription.subject_id = payload.subject_id
    if payload.institution_type_id is not None:
        subscription.institution_type_id = payload.institution_type_id

    await db.commit()
    await db.refresh(subscription)

    return await admin_service.get_subscription_item(db, subscription)


@router.post(
    "/subscriptions/{subscription_id}/extend", response_model=AdminSubscriptionItem
)
async def extend_subscription(
    subscription_id: int,
    payload: AdminSubscriptionExtend,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    """Продлевает подписку на N месяцев.

    Если подписка уже истекла, отсчёт идёт от сегодняшнего дня, а не от
    старой даты окончания - иначе продление "съедалось" прошедшим временем.
    """
    subscription = await _get_subscription_or_404(db, subscription_id)

    start = max(subscription.end_date, admin_service.local_today())
    subscription.end_date = _add_months(start, payload.months)

    await db.commit()
    await db.refresh(subscription)

    return await admin_service.get_subscription_item(db, subscription)


@router.delete(
    "/subscriptions/{subscription_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_subscription(
    subscription_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_superuser),
):
    subscription = await _get_subscription_or_404(db, subscription_id)
    await db.delete(subscription)
    await db.commit()
