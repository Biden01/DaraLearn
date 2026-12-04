"""
Design templates for presentations: a .pptx made in PowerPoint (slide
master, layouts, fonts, colours) that an admin uploads in the CRM. AI
generation can then pour its content into a template's layouts instead of
python-pptx's blank default.

The .pptx lives in uploads/presentation_templates/ under a random 128-bit name
(uploads/ is a static mount, so the name is what keeps it unlisted); the
preview image in media/presentation_templates/{id}/ is public, like slides.
"""
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from src.db.base import Base


class PresentationTemplate(Base):
    __tablename__ = "presentation_templates"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    # Free text on purpose ("Математика", "Бастауыш сынып", "Жалпы") - a
    # template often fits several subjects or none in particular.
    subject: Mapped[str | None] = mapped_column(String(100), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relative to the backend working dir, e.g. "uploads/presentation_templates/<uuid>.pptx"
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    original_filename: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Relative to media/, e.g. "presentation_templates/3/preview.png"; null if rendering failed
    preview_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    layout_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
