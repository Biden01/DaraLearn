"""
Presentation models: uploaded or AI-generated slide decks, converted to a
sequence of slide images that a classroom display can render.
"""
import enum
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.db.base import Base

if TYPE_CHECKING:
    from src.models.user import User


class PresentationSource(str, enum.Enum):
    """Where the source file came from"""
    UPLOAD = "upload"
    AI = "ai"


class PresentationStatus(str, enum.Enum):
    """Slide-conversion pipeline status"""
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class Presentation(Base):
    """
    A presentation (uploaded PDF/PPTX or AI-generated PPTX) along with the
    slide images produced by the conversion pipeline.
    """
    __tablename__ = "presentations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    source: Mapped[PresentationSource] = mapped_column(
        Enum(PresentationSource, native_enum=False, length=20), nullable=False
    )
    original_filename: Mapped[str | None] = mapped_column(String(300), nullable=True)

    slide_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[PresentationStatus] = mapped_column(
        Enum(PresentationStatus, native_enum=False, length=20),
        default=PresentationStatus.PROCESSING,
        nullable=False,
    )
    # Ordered list of paths relative to media/, e.g. "presentations/12/slide_001.png"
    slide_image_paths: Mapped[list] = mapped_column(JSON, default=list)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", back_populates="presentations")
