"""
Editable slide data behind an AI-generated presentation.

The AI produces a slide list (title / content / two_column slides) that is
laid out in a design template and converted to images. Keeping that list
lets the teacher edit any slide afterwards: the editor saves a new list, the
.pptx is rebuilt from it in the chosen template and converted again.
Uploaded presentations have no draft - their source is the teacher's file.
"""
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from src.db.base import Base


class PresentationDraft(Base):
    __tablename__ = "presentation_drafts"

    presentation_id: Mapped[int] = mapped_column(
        ForeignKey("presentations.id", ondelete="CASCADE"), primary_key=True
    )
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("presentation_templates.id", ondelete="SET NULL"), nullable=True
    )
    subject: Mapped[str | None] = mapped_column(String(200), nullable=True)
    grade: Mapped[str | None] = mapped_column(String(50), nullable=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    # Latest built .pptx, relative to the backend working dir
    source_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
