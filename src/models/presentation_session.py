"""
A live classroom show of a ready Presentation.

The classroom screen joins by a short memorable `show_code` ("aq-borik-27")
and a teacher's phone pairs to it through a QR code carrying a one-time
`pairing_token`. Each successful pairing hands the phone its own controller
key; only sha256 hashes of those keys are stored, in `controller_key_hashes`.

Live state that changes many times a second (laser pointer, open sockets)
lives in memory (src/services/present_rooms.py). Only the slide position is
written here, so a backend restart (uvicorn runs with --reload) resumes the
show on the same slide and already-paired phones reconnect without a new QR.
"""
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.db.base import Base


class PresentationSession(Base):
    __tablename__ = "presentation_sessions"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    presentation_id: Mapped[int] = mapped_column(
        ForeignKey("presentations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    show_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    # Shown on the classroom screen as a QR code until a phone uses it.
    # Single-use: rotated on every successful pairing.
    pairing_token: Mapped[str] = mapped_column(String(64), nullable=False)
    controller_key_hashes: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    current_slide: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    presentation = relationship("Presentation")

    def is_live(self) -> bool:
        return self.is_active and self.expires_at > datetime.now(timezone.utc)
