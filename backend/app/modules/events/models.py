from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class LearningEvent(Base):
    """Один ответ ученика на задание. Практика и независимая проверка различаются полем source."""
    __tablename__ = "learning_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), index=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id"))
    attempt_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    source: Mapped[str] = mapped_column(String(20))  # diagnostic | practice | verification
    correct: Mapped[bool] = mapped_column(Boolean)
    choice: Mapped[int | None] = mapped_column(Integer, nullable=True)
    answer_payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    task_version_id: Mapped[int | None] = mapped_column(ForeignKey("task_versions.id"), nullable=True)
    # отметки честности ответа через запятую: away (уходил с вкладки), fast, late, repeat (задание уже видел)
    flags: Mapped[str | None] = mapped_column(String(60), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class ActivityDay(Base):
    """Время ученика на сайте за день (по Казахстану). Браузер раз в минуту шлёт «я здесь», пока вкладка открыта
    и ученик недавно что-то делал; сервер добавляет время с прошлого сигнала, но не больше PING_MAX_GAP."""
    __tablename__ = "activity_days"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    seconds: Mapped[int] = mapped_column(Integer, default=0)
    last_ping_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
