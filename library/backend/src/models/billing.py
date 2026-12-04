from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.db.base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class PlatformSubscription(Base):
    """Платформа бойынша жазылым (бір пайдаланушыға бір жазба)."""

    __tablename__ = "platform_subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now
    )

    user = relationship("User")

    @property
    def is_active(self) -> bool:
        return self.end_date >= date.today()


class Payment(Base):
    """Төлем. Статус: pending -> awaiting_confirmation -> paid | rejected | cancelled."""

    __tablename__ = "payments"

    STATUS_PENDING = "pending"
    STATUS_AWAITING = "awaiting_confirmation"
    STATUS_PAID = "paid"
    STATUS_REJECTED = "rejected"
    STATUS_CANCELLED = "cancelled"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    months: Mapped[int] = mapped_column(Integer, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)  # KZT
    currency: Mapped[str] = mapped_column(String(3), default="KZT")
    status: Mapped[str] = mapped_column(String(32), default=STATUS_PENDING, index=True)
    provider: Mapped[str] = mapped_column(String(32), default="kaspi_manual")
    # Төлем жасағанда Kaspi-дің түсініктеме жолына жазылатын қысқа код
    reference: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    external_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    confirmed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user = relationship("User", foreign_keys=[user_id])
