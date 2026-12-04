"""FastAPI dependencies"""
from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.core.security import user_id_from_session
from src.db.session import get_db
from src.models.user import User
from src.services import billing_service, user_service

async def get_current_user(
    dl_session: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Пользователь по общей сессии платформы (cookie dl_session от DaraLearn).

    Bearer-токены старого Ustaz не принимаются: после переноса у пользователей новые id,
    и старый токен указывал бы на чужой аккаунт.
    """
    user_id = user_id_from_session(dl_session)
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Нужно войти")

    user = await user_service.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Нужно войти")
    return user


async def get_current_superuser(
    current_user: User = Depends(get_current_user),
) -> User:
    """Get current authenticated superuser (is_admin or is_superuser)"""
    if not (current_user.is_admin or current_user.is_superuser):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superuser access required",
        )
    return current_user


async def get_subscribed_user(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Материалдарға қолжетімділік: белсенді жазылым (админдерге қажет емес).

    SUBSCRIPTION_ENFORCEMENT өшірулі болса - тек логин талап етіледі.
    """
    if not settings.SUBSCRIPTION_ENFORCEMENT:
        return current_user
    if not await billing_service.has_active_access(db, current_user):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="subscription_required",
        )
    return current_user


__all__ = [
    "get_current_user",
    "get_current_superuser",
    "get_subscribed_user",
    "get_db",
]
