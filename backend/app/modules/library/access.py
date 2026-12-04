"""Доступ к платному: открытие материалов и списание кредитов ИИ.

Тарифы (бесплатный лимит, подписка, кредиты) включаются на этапе 2 плана слияния; пока доступ открыт всем,
но все места, где он проверяется, уже вызывают эти функции.
"""
from sqlalchemy.orm import Session


def open_material(db: Session, user, kind: str, ref: int, owner_id: int | None = None) -> dict:
    """Учитель открывает материал (kind: card | qmj). Своё — всегда бесплатно."""
    return {"allowed": True}
