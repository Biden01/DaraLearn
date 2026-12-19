from datetime import date, datetime

from sqlalchemy import Date, DateTime, Float, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class DevTask(Base):
    """Карточка Scrum-доски команды разработки."""
    __tablename__ = "dev_tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text, default="")
    column: Mapped[str] = mapped_column(String(20), default="backlog", index=True)
    position: Mapped[float] = mapped_column(Float, default=0)
    assignee: Mapped[str] = mapped_column(String(20), default="")
    points: Mapped[int] = mapped_column(Integer, default=0)
    label: Mapped[str] = mapped_column(String(20), default="")
    sprint: Mapped[int | None] = mapped_column(Integer, nullable=True)  # номер закрытого спринта — карточка в архиве
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # когда попала в «Готово» (burndown)
    # недельная цель и галочка с проверкой: week — понедельник недели; check_state — '' | checking | manual | done | failed
    week: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    check_state: Mapped[str] = mapped_column(String(10), default="", server_default="")
    check_evidence: Mapped[str] = mapped_column(Text, default="", server_default="")  # что прислал исполнитель
    check_note: Mapped[str] = mapped_column(Text, default="", server_default="")  # почему ✓ или ✗
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class DevSprint(Base):
    """Закрытый спринт: сроки и ретроспектива. Текущий спринт строки не имеет — он начинается с закрытия прошлого."""
    __tablename__ = "dev_sprints"

    number: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    retro_good: Mapped[str] = mapped_column(Text, default="", server_default="")
    retro_improve: Mapped[str] = mapped_column(Text, default="", server_default="")
    retro_actions: Mapped[str] = mapped_column(Text, default="", server_default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class DevStandup(Base):
    """Daily stand-up: одна запись на участника в день."""
    __tablename__ = "dev_standups"
    __table_args__ = (UniqueConstraint("day", "member", name="uq_dev_standups_day_member"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    member: Mapped[str] = mapped_column(String(20))
    yesterday: Mapped[str] = mapped_column(Text, default="", server_default="")
    today: Mapped[str] = mapped_column(Text, default="", server_default="")
    blockers: Mapped[str] = mapped_column(Text, default="", server_default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
