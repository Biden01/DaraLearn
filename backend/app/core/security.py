"""Пароли (bcrypt) и сессия ученика: JWT в httpOnly-cookie."""
from datetime import datetime, timedelta, timezone

import base64
import hashlib
import hmac

import bcrypt
import jwt
from fastapi import Cookie, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db

COOKIE = "dl_session"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def _verify_django_pbkdf2(password: str, hashed: str) -> bool:
    """Хеши из старого Django-приложения Ustaz: pbkdf2_sha256$итерации$соль$base64."""
    try:
        _, iterations, salt, expected = hashed.split("$", 3)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations))
        return hmac.compare_digest(base64.b64encode(dk).decode(), expected)
    except (ValueError, TypeError):
        return False


def needs_rehash(hashed: str) -> bool:
    return hashed.startswith("pbkdf2_sha256$")


def verify_password(password: str, hashed: str) -> bool:
    if not hashed:
        return False
    if hashed.startswith("pbkdf2_sha256$"):
        return _verify_django_pbkdf2(password, hashed)
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def set_session(response: Response, user_id: int, imp: int | None = None) -> None:
    """imp — id админа, который смотрит кабинет глазами этого пользователя (режим «Смотреть как»)."""
    exp = datetime.now(timezone.utc) + timedelta(days=settings.session_days)
    claims = {"sub": str(user_id), "exp": exp}
    if imp:
        claims["imp"] = str(imp)
    token = jwt.encode(claims, settings.jwt_secret, algorithm="HS256")
    response.set_cookie(COOKIE, token, max_age=settings.session_days * 86400, httponly=True,
                        secure=settings.is_production, samesite="lax", path="/api")


def clear_session(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/api")


def session_impersonator(dl_session: str = Cookie(default="")) -> int | None:
    """id админа, если текущая сессия — режим «Смотреть как», иначе None."""
    try:
        imp = jwt.decode(dl_session, settings.jwt_secret, algorithms=["HS256"]).get("imp")
    except jwt.PyJWTError:
        return None
    return int(imp) if imp else None


def current_user(dl_session: str = Cookie(default=""), db: Session = Depends(get_db)):
    # Импорт здесь, чтобы core не зависел от модулей при загрузке.
    from app.modules.school.models import User

    if not dl_session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Нужно войти")
    try:
        payload = jwt.decode(dl_session, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Сессия истекла")
    user = db.get(User, int(payload["sub"]))
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Нужно войти")
    return user


def require_role(*roles: str):
    """Зависимость: пользователь с одной из ролей (админ проходит всегда)."""
    def dep(user=Depends(current_user)):
        if user.role != "admin" and user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        return user
    return dep
