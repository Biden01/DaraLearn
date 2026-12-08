"""Библиотека DaraUstaz (бывший Ustaz): таблицы схемы library.

Таблицы созданы alembic'ом прежнего сервиса библиотеки; теперь их схему ведут миграции платформы
(0026 и дальше). Классы с префиксом Lib — чтобы не путать с Subject/Lesson/Task платформы.
Время в старых таблицах — без часового пояса (UTC), в новых (оплата, презентации) — с поясом.
"""
from datetime import date, datetime, timezone

from sqlalchemy import (JSON, Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Table,
                        UniqueConstraint,
                        Text)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base

S = "library"
SCHEMA = {"schema": S}


def utcnow() -> datetime:
    """Для колонок без пояса (как писал прежний сервис: datetime.utcnow)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def now() -> datetime:
    return datetime.now(timezone.utc)


def _fk(table: str, ondelete: str | None = None) -> ForeignKey:
    return ForeignKey(f"{S}.{table}.id", ondelete=ondelete)


# ---------- Таксономия: предметы библиотеки, типы учреждений, «окна» (типы материалов)

subject_window = Table("subject_window", Base.metadata,
                       Column("subject_id", Integer, _fk("subjects", "CASCADE")),
                       Column("window_id", Integer, _fk("windows", "CASCADE")), **SCHEMA)

card_subject = Table("card_subject", Base.metadata,
                     Column("card_id", Integer, _fk("cards", "CASCADE")),
                     Column("subject_id", Integer, _fk("subjects", "CASCADE")), **SCHEMA)

card_favorites = Table("card_favorites", Base.metadata,
                       Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE")),
                       Column("card_id", Integer, _fk("cards", "CASCADE")), **SCHEMA)

qmj_subjects = Table("qmj_subjects", Base.metadata,
                     Column("qmj_id", Integer, _fk("qmj", "CASCADE")),
                     Column("subject_id", Integer, _fk("subjects", "CASCADE")), **SCHEMA)


class LibSubject(Base):
    """Предмет библиотеки (код Ustaz: math, kaz…); platform_slug — предмет платформы, is_level — ступень."""
    __tablename__ = "subjects"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    code: Mapped[str] = mapped_column(String(50), unique=True)
    platform_slug: Mapped[str | None] = mapped_column(String(50))
    section: Mapped[str | None] = mapped_column(String(30))
    is_level: Mapped[bool] = mapped_column(Boolean, default=False)
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)
    image_url: Mapped[str | None] = mapped_column(String(500))
    hero_image_url: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class LibWindow(Base):
    """Тип материала (раздел каталога): «Презентации», «Видео», «ҚМЖ»…"""
    __tablename__ = "windows"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    template_id: Mapped[int | None] = mapped_column(_fk("templates"))
    link: Mapped[str | None] = mapped_column(String(255))
    nsub: Mapped[bool | None] = mapped_column(Boolean, default=False)
    image_url: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)


class LibTemplate(Base):
    __tablename__ = "templates"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    code_name: Mapped[str] = mapped_column(String(50), unique=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)


# ---------- Материалы (карточки)

class CardTopic(Base):
    __tablename__ = "card_topics"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(255))
    parent_topic_id: Mapped[int | None] = mapped_column(_fk("card_topics", "CASCADE"))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)


class Card(Base):
    """Материал. Файл — file_path (на диске, /media или /uploads) или внешняя ссылка url."""
    __tablename__ = "cards"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)
    level: Mapped[str | None] = mapped_column(String(12))  # preschool | primary | basic | senior
    for_all_subjects: Mapped[bool] = mapped_column(Boolean, default=False)
    grade: Mapped[int | None] = mapped_column(Integer)
    quarter: Mapped[int | None] = mapped_column(Integer)
    topic_id: Mapped[int | None] = mapped_column(_fk("card_topics"))
    window_id: Mapped[int | None] = mapped_column(_fk("windows"))
    subject_card: Mapped[str | None] = mapped_column(String(255))
    file_path: Mapped[str | None] = mapped_column(String(500))
    url: Mapped[str | None] = mapped_column(String(500))
    iframe: Mapped[bool | None] = mapped_column(Boolean, default=True)
    img1_url: Mapped[str | None] = mapped_column(String(500))
    img2_url: Mapped[str | None] = mapped_column(String(500))
    img3_url: Mapped[str | None] = mapped_column(String(500))
    img4_url: Mapped[str | None] = mapped_column(String(500))
    img5_url: Mapped[str | None] = mapped_column(String(500))
    video1_url: Mapped[str | None] = mapped_column(String(500))
    video1_file_path: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    topic = relationship(CardTopic)
    window = relationship(LibWindow)
    subjects = relationship(LibSubject, secondary=card_subject)


class CardIssue(Base):
    """Материал не открывается (файла нет, пусто, внешняя ссылка мертва) — в каталоге не показываем."""
    __tablename__ = "card_issues"
    __table_args__ = SCHEMA

    card_id: Mapped[int] = mapped_column(_fk("cards", "CASCADE"), primary_key=True)
    issue: Mapped[str] = mapped_column(String(32))
    detail: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)


class CardPlatformSubject(Base):
    """Карточка → предмет платформы (slug из public.subjects). Производная таблица таксономии."""
    __tablename__ = "card_platform_subject"
    __table_args__ = SCHEMA

    card_id: Mapped[int] = mapped_column(_fk("cards", "CASCADE"), primary_key=True)
    slug: Mapped[str] = mapped_column(String(50), primary_key=True)
    section: Mapped[str | None] = mapped_column(String(30))


# ---------- ҚМЖ (краткосрочные планы)

class Qmj(Base):
    __tablename__ = "qmj"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    grade: Mapped[int | None] = mapped_column(Integer)
    quarter: Mapped[int | None] = mapped_column(Integer)
    code: Mapped[str | None] = mapped_column(String(50))  # код предмета библиотеки
    title: Mapped[str] = mapped_column(Text)
    text: Mapped[str | None] = mapped_column(Text)  # цели обучения
    hour: Mapped[int | None] = mapped_column(Integer, default=1)
    order: Mapped[int | None] = mapped_column(Integer, default=0)
    file: Mapped[str | None] = mapped_column(String(500))
    author_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    files = relationship("QmjFile", cascade="all, delete-orphan", order_by="QmjFile.id")
    subjects = relationship(LibSubject, secondary=qmj_subjects)


class QmjFile(Base):
    __tablename__ = "qmj_files"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    file: Mapped[str] = mapped_column(String(500))
    file_size: Mapped[int | None] = mapped_column(Integer)
    file_type: Mapped[str | None] = mapped_column(String(10))
    qmj_id: Mapped[int] = mapped_column(_fk("qmj", "CASCADE"))
    uploaded_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    uploaded_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)


# ---------- Тесты учителя

class LibTest(Base):
    __tablename__ = "tests"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    subject: Mapped[str] = mapped_column(String(200))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    duration: Mapped[int] = mapped_column(Integer, default=30)
    difficulty: Mapped[str] = mapped_column(String(10), default="medium")
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    questions = relationship("LibQuestion", cascade="all, delete-orphan",
                             order_by="(LibQuestion.order, LibQuestion.id)")


class LibQuestion(Base):
    __tablename__ = "questions"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = mapped_column(_fk("tests", "CASCADE"))
    text: Mapped[str] = mapped_column(Text)
    photo: Mapped[str | None] = mapped_column(String(500))
    video: Mapped[str | None] = mapped_column(String(500))
    order: Mapped[int | None] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    answers = relationship("LibAnswer", cascade="all, delete-orphan", order_by="(LibAnswer.order, LibAnswer.id)")


class LibAnswer(Base):
    __tablename__ = "answers"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(_fk("questions", "CASCADE"))
    text: Mapped[str] = mapped_column(String(500))
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    order: Mapped[int | None] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class LibTestResult(Base):
    """Результат прохождения теста по ссылке (ученик вводит имя, без аккаунта)."""
    __tablename__ = "test_results"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = mapped_column(_fk("tests", "CASCADE"))
    student_name: Mapped[str] = mapped_column(String(200))
    group_name: Mapped[str | None] = mapped_column(String(200))
    correct_answers: Mapped[int] = mapped_column(Integer, default=0)
    total_questions: Mapped[int] = mapped_column(Integer)
    percentage: Mapped[float] = mapped_column(Float)
    warning_count: Mapped[int] = mapped_column(Integer, default=0)
    attempt_count: Mapped[int] = mapped_column(Integer, default=1)
    started_at: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    link_id: Mapped[int | None] = mapped_column(_fk("test_links", "SET NULL"), index=True)  # миграция 0027
    student_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)  # 0030: вошедший ученик


class TestLink(Base):
    """Ссылка ученикам на тест (код в адресе). owner_id — учитель, выдавший ссылку (миграция 0027)."""
    __tablename__ = "test_links"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = mapped_column(_fk("tests", "CASCADE"))
    unique_hash: Mapped[str] = mapped_column(String(100), unique=True)
    group_name: Mapped[str | None] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    max_attempts: Mapped[int | None] = mapped_column(Integer)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    attempts_count: Mapped[int] = mapped_column(Integer, default=0)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    class_id: Mapped[int | None] = mapped_column(ForeignKey("classes.id", ondelete="SET NULL"), index=True)  # миграция 0030
    created_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    @property
    def is_valid(self) -> bool:
        if not self.is_active or (self.expires_at and self.expires_at < utcnow()):
            return False
        return not (self.max_attempts and self.attempts_count >= self.max_attempts)


# ---------- Оплата

class PlatformSubscription(Base):
    """Подписка DaraUstaz: одна запись на пользователя, активна по end_date включительно."""
    __tablename__ = "platform_subscriptions"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    end_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    @property
    def is_active(self) -> bool:
        return self.end_date >= date.today()


class Payment(Base):
    """Платёж прежнего ручного потока (до 06.12.2026; сейчас оплата через менеджера, таблица — история): pending → awaiting_confirmation → paid | rejected | cancelled."""
    __tablename__ = "payments"
    __table_args__ = SCHEMA

    PENDING, AWAITING, PAID, REJECTED, CANCELLED = (
        "pending", "awaiting_confirmation", "paid", "rejected", "cancelled")

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    months: Mapped[int] = mapped_column(Integer)
    amount: Mapped[int] = mapped_column(Integer)  # тенге
    currency: Mapped[str] = mapped_column(String(3), default="KZT")
    status: Mapped[str] = mapped_column(String(32), default="pending")
    provider: Mapped[str] = mapped_column(String(32), default="kaspi_manual")
    product: Mapped[str] = mapped_column(String(30), default="subscription")  # subscription | credits_100… (0028)
    reference: Mapped[str] = mapped_column(String(16), unique=True)
    external_id: Mapped[str | None] = mapped_column(String(128))
    note: Mapped[str | None] = mapped_column(Text)
    confirmed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- Презентации и показ на уроке

class Presentation(Base):
    __tablename__ = "presentations"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(300))
    source: Mapped[str] = mapped_column(String(20))  # upload | ai (прежний сервис хранил enum по имени: UPLOAD/AI)
    original_filename: Mapped[str | None] = mapped_column(String(300))
    slide_count: Mapped[int | None] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="PROCESSING")  # PROCESSING | READY | FAILED
    slide_image_paths: Mapped[list | None] = mapped_column(JSON, default=list)
    error_message: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class PresentationSession(Base):
    __tablename__ = "presentation_sessions"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    presentation_id: Mapped[int] = mapped_column(_fk("presentations", "CASCADE"))
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    show_code: Mapped[str] = mapped_column(String(40), unique=True)
    pairing_token: Mapped[str] = mapped_column(String(64))
    controller_key_hashes: Mapped[list] = mapped_column(JSON, default=list)
    current_slide: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    presentation = relationship(Presentation)

    def is_live(self) -> bool:
        return self.is_active and self.expires_at > now()


class PresentationTemplate(Base):
    __tablename__ = "presentation_templates"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(150))
    subject: Mapped[str | None] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(Text)
    file_path: Mapped[str] = mapped_column(String(500))
    original_filename: Mapped[str | None] = mapped_column(String(300))
    preview_path: Mapped[str | None] = mapped_column(String(500))
    layout_count: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class PresentationDraft(Base):
    __tablename__ = "presentation_drafts"
    __table_args__ = SCHEMA

    presentation_id: Mapped[int] = mapped_column(_fk("presentations", "CASCADE"), primary_key=True)
    template_id: Mapped[int | None] = mapped_column(_fk("presentation_templates", "SET NULL"))
    subject: Mapped[str | None] = mapped_column(String(200))
    grade: Mapped[str | None] = mapped_column(String(50))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    source_path: Mapped[str | None] = mapped_column(String(500))
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


# ---------- ИИ: чаты и сгенерированные материалы

class ChatConversation(Base):
    __tablename__ = "chat_conversations"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str | None] = mapped_column(String(200))
    subject: Mapped[str | None] = mapped_column(String(50))
    message_count: Mapped[int | None] = mapped_column(Integer, default=0)
    total_tokens: Mapped[int | None] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    messages = relationship("ChatMessage", cascade="all, delete-orphan", order_by="ChatMessage.id")


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(_fk("chat_conversations", "CASCADE"))
    role: Mapped[str] = mapped_column(String(20))  # user | model
    content: Mapped[str] = mapped_column(Text)
    input_tokens: Mapped[int | None] = mapped_column(Integer)
    output_tokens: Mapped[int | None] = mapped_column(Integer)
    total_tokens: Mapped[int | None] = mapped_column(Integer)
    extra_data: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)


class TeachingMaterial(Base):
    """Сгенерированный ИИ материал: КМЖ, тест, ДЗ, рубрика (content — JSON)."""
    __tablename__ = "teaching_materials"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    material_type: Mapped[str] = mapped_column(String(20))  # LESSON_PLAN | TEST | HOMEWORK | RUBRIC
    title: Mapped[str] = mapped_column(String(300))
    subject: Mapped[str] = mapped_column(String(100))
    grade: Mapped[str] = mapped_column(String(50))
    topic: Mapped[str] = mapped_column(String(300))
    content: Mapped[dict] = mapped_column(JSON)
    ai_model: Mapped[str | None] = mapped_column(String(50))
    difficulty_level: Mapped[str | None] = mapped_column(String(20))
    estimated_time: Mapped[int | None] = mapped_column(Integer)
    question_count: Mapped[int | None] = mapped_column(Integer)
    tags: Mapped[list | None] = mapped_column(JSON)
    view_count: Mapped[int | None] = mapped_column(Integer, default=0)
    download_count: Mapped[int | None] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    # оценка учителя «Қалай шықты?» (миграция 0034): 1–5, что не понравилось (коды), свой текст
    rating: Mapped[int | None] = mapped_column(Integer)
    rating_issues: Mapped[list | None] = mapped_column(JSON)
    rating_text: Mapped[str | None] = mapped_column(Text)
    rated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    feedback_id: Mapped[int | None] = mapped_column(_fk("feedback", "SET NULL"))


# ---------- Сброс пароля по документу (проверяет администратор)

class PasswordResetRequest(Base):
    __tablename__ = "password_reset_requests"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    iin: Mapped[str] = mapped_column(String(12))
    document_path: Mapped[str] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(20))
    approve_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


# ---------- Кредиты ИИ и открытия материалов (миграция 0028)

class CreditEntry(Base):
    """Журнал кредитов. bucket: month — месячные кредиты подписки (сгорают в конце месяца),
    extra — стартовые и купленные (не сгорают). key уникален у пользователя — без двойных начислений/списаний."""
    __tablename__ = "credit_ledger"
    __table_args__ = (UniqueConstraint("user_id", "key"), SCHEMA)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    bucket: Mapped[str] = mapped_column(String(10))  # month | extra
    delta: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(40))  # welcome | month | expire | pack | grant | spend:<feature> | refund
    key: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class MaterialView(Base):
    """Открытие материала без подписки: одна запись на материал в месяц (повтор бесплатен)."""
    __tablename__ = "material_views"
    __table_args__ = (UniqueConstraint("user_id", "kind", "ref", "month"), SCHEMA)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # card | qmj
    ref: Mapped[int] = mapped_column(Integer)
    month: Mapped[date] = mapped_column(Date)  # первое число месяца
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AiUsage(Base):
    """Каждый вызов ИИ из библиотеки: кто, какая функция, модель и токены — для расхода в админке (миграция 0029)."""
    __tablename__ = "ai_usage"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    feature: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(60))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    ok: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


# ---------- БЖБ/ТЖБ онлайн (миграция 0031)

class SorLink(Base):
    """Ссылка ученикам на БЖБ/ТЖБ из ИИ-материала: ученик пишет ответы, учитель ставит баллы по дескрипторам."""
    __tablename__ = "sor_links"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(_fk("teaching_materials", "CASCADE"), index=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    class_id: Mapped[int | None] = mapped_column(ForeignKey("classes.id", ondelete="SET NULL"), index=True)
    code: Mapped[str] = mapped_column(String(32), unique=True)
    group_name: Mapped[str | None] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class SorAnswer(Base):
    """Работа ученика: ответы по заданиям; marks — отмеченные дескрипторы {n: [индексы]}, points — итог."""
    __tablename__ = "sor_answers"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    link_id: Mapped[int] = mapped_column(_fk("sor_links", "CASCADE"), index=True)
    student_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    student_name: Mapped[str] = mapped_column(String(200))
    token: Mapped[str] = mapped_column(String(32), unique=True)  # ученик по нему видит свой балл
    answers: Mapped[dict] = mapped_column(JSON)
    marks: Mapped[dict | None] = mapped_column(JSON)
    comment: Mapped[str | None] = mapped_column(Text)
    points: Mapped[int | None] = mapped_column(Integer)
    max_points: Mapped[int] = mapped_column(Integer)
    seconds: Mapped[int | None] = mapped_column(Integer)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    graded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CrmLead(Base):
    """Обзвон учителей: состояние контакта. locked_* — номер выдан менеджеру, другим не выдаём (20 мин)."""
    __tablename__ = "crm_leads"
    __table_args__ = SCHEMA

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)  # new|no_answer|callback|thinking|wa|skipped|bought|refused|wrong
    next_call_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_call_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    calls: Mapped[int] = mapped_column(Integer, default=0)
    note: Mapped[str | None] = mapped_column(Text)
    manager_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    locked_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CrmCall(Base):
    """Журнал звонков: кто звонил, итог, комментарий, когда перезвонить."""
    __tablename__ = "crm_calls"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    manager_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    outcome: Mapped[str] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(Text)
    callback_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class Feedback(Base):
    """Пікірлер учителей о DaraUstaz: оценка 1–5 и/или текст. Оставляют из ненавязчивого окошка,
    которое всплывает после работы с функцией, или из меню («Пікір қалдыру»). Читают в админке → «Пікірлер»."""
    __tablename__ = "feedback"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    rating: Mapped[int | None] = mapped_column(Integer)  # 1..5; пусто — только текст
    text: Mapped[str | None] = mapped_column(Text)
    page: Mapped[str | None] = mapped_column(String(200))  # где оставили: #/ai, #/pres…
    feature: Mapped[str | None] = mapped_column(String(60))  # после какой функции всплыло окошко (ai, kmzh, pres…)
    source: Mapped[str] = mapped_column(String(10), default="popup")  # popup | menu
    status: Mapped[str] = mapped_column(String(10), default="new", index=True)  # new | read | archived
    admin_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class MaterialPublication(Base):
    """Учитель сам отправляет свой ИИ-материал в общий каталог (миграция 0034). content — снимок на момент
    отправки: модератор одобряет именно его, и последующие правки учителя в каталог не попадают.
    После одобрения создаётся карточка каталога (card_id) с автором и Word-файлом."""
    __tablename__ = "material_publications"
    __table_args__ = SCHEMA

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int | None] = mapped_column(_fk("teaching_materials", "SET NULL"), unique=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # lesson_plan | test | sor …
    title: Mapped[str] = mapped_column(String(300))
    subject: Mapped[str | None] = mapped_column(String(100))
    grade: Mapped[str | None] = mapped_column(String(50))
    topic: Mapped[str | None] = mapped_column(String(300))
    content: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(10), default="pending", index=True)  # pending | approved | rejected
    reason: Mapped[str | None] = mapped_column(Text)  # почему отклонено
    card_id: Mapped[int | None] = mapped_column(_fk("cards", "SET NULL"), unique=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
