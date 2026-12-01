from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class School(Base):
    __tablename__ = "schools"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    city: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str | None] = mapped_column(String(320), unique=True, index=True, nullable=True)
    login: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)  # для учеников без email
    password_hash: Mapped[str] = mapped_column(String(255))  # bcrypt; у учителей из Ustaz бывает Django pbkdf2_sha256
    phone: Mapped[str | None] = mapped_column(String(15), unique=True, index=True, nullable=True)  # вход учителей Ustaz
    iin: Mapped[str | None] = mapped_column(String(12), unique=True, index=True, nullable=True)
    ustaz_id: Mapped[int | None] = mapped_column(Integer, unique=True, nullable=True)  # id в старой базе Ustaz (для переноса)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    terms_version: Mapped[str | None] = mapped_column(String(20), nullable=True)
    terms_accepted_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    library_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # модератор библиотеки DaraUstaz
    name: Mapped[str] = mapped_column(String(200))
    grade: Mapped[int] = mapped_column(Integer, default=8, server_default="8")
    lang: Mapped[str] = mapped_column(String(2), default="kk", server_default="kk")  # kk | ru
    role: Mapped[str] = mapped_column(String(20), default="student", server_default="student")  # student | teacher | curator | admin | parent
    school_id: Mapped[int | None] = mapped_column(ForeignKey("schools.id", ondelete="SET NULL"), nullable=True, index=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    weekly_goal: Mapped[int] = mapped_column(Integer, default=30, server_default="30")  # заданий в неделю
    family_code: Mapped[str | None] = mapped_column(String(8), unique=True, index=True, nullable=True)  # код ученика для привязки родителя
    gender: Mapped[str | None] = mapped_column(String(1), nullable=True)  # f | m — выбирает сам ученик, по нему набор аватарок
    avatar: Mapped[str | None] = mapped_column(String(8), nullable=True)  # id картинки из /avatars (g01, b07…); пусто — буква имени
    streak_freezes: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # запас заморозок серии, максимум 2
    freeze_milestone: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # до какого рубежа (серия // 7) уже начислено
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    @property
    def ustaz_linked(self) -> bool:
        """Аккаунт связан с библиотекой Ustaz (перенесён или привязан) — блок привязки не нужен."""
        return self.ustaz_id is not None


class StreakFreezeUse(Base):
    """День, когда заморозка серии спасла пропуск — чтобы не списывать повторно и красиво показать в календаре."""
    __tablename__ = "streak_freeze_uses"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ParentLink(Base):
    """Связь родитель↔ученик: родитель видит план, выполнение и подтверждённые навыки без сравнения с другими."""
    __tablename__ = "parent_links"
    __table_args__ = (UniqueConstraint("parent_id", "student_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CalendarEvent(Base):
    __tablename__ = "calendar_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    day: Mapped[date] = mapped_column(Date, index=True)
    time: Mapped[str] = mapped_column(String(5), default="")
    kind: Mapped[str] = mapped_column(String(20), default="lesson")  # lesson | homework | test | other
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ScheduleLesson(Base):
    """Урок в недельном расписании учителя: класс, день недели, время начала и длительность. Ведёт сам учитель."""
    __tablename__ = "schedule_lessons"

    id: Mapped[int] = mapped_column(primary_key=True)
    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id", ondelete="CASCADE"), index=True)
    weekday: Mapped[int] = mapped_column(Integer)          # 0 — понедельник … 5 — суббота
    start: Mapped[str] = mapped_column(String(5))          # «08:30»
    minutes: Mapped[int] = mapped_column(Integer, default=45)
    room: Mapped[str] = mapped_column(String(30), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


SUPPORT_TOPICS = ("account", "bug", "lessons", "tutor", "idea", "other")


class SupportMessage(Base):
    __tablename__ = "support_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    text: Mapped[str] = mapped_column(Text)
    topic: Mapped[str] = mapped_column(String(20), default="other", server_default="other", index=True)  # см. SUPPORT_TOPICS
    status: Mapped[str] = mapped_column(String(10), default="new", server_default="new", index=True)  # new | done
    resolved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SchoolClass(Base):
    __tablename__ = "classes"

    id: Mapped[int] = mapped_column(primary_key=True)
    school_id: Mapped[int] = mapped_column(ForeignKey("schools.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(50))          # «8А»
    grade: Mapped[int] = mapped_column(Integer, default=8, server_default="8")
    subject: Mapped[str] = mapped_column(String(50), default="math")
    arm: Mapped[str] = mapped_column(String(10), default="", server_default="")  # treatment | control (пилот)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ClassMember(Base):
    __tablename__ = "class_members"
    __table_args__ = (UniqueConstraint("class_id", "user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Invite(Base):
    """Код приглашения: в школу (учитель/куратор) или в класс (ученик)."""
    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    role: Mapped[str] = mapped_column(String(20))  # student | teacher | curator
    school_id: Mapped[int] = mapped_column(ForeignKey("schools.id", ondelete="CASCADE"))
    class_id: Mapped[int | None] = mapped_column(ForeignKey("classes.id", ondelete="CASCADE"), nullable=True)
    max_uses: Mapped[int] = mapped_column(Integer, default=200)
    uses: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
