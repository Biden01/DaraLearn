from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# Тексты хранятся парами {"kk": ..., "ru": ...}.

# Типы ошибок за неверными вариантами ответа (заблуждения): база (пререквизит), условие задачи,
# стратегия решения, вычисления. Это доказательства для учителя; правила decision-v1 их не используют.
ERROR_KINDS = ("base", "condition", "strategy", "calc")


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(50), unique=True)
    title: Mapped[dict] = mapped_column(JSON)
    sym: Mapped[str] = mapped_column(String(10))
    color: Mapped[str] = mapped_column(String(20), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=False)  # есть ли материалы
    order: Mapped[int] = mapped_column(Integer, default=0)
    source: Mapped[str] = mapped_column(String(10), default="seed", server_default="seed")


class Course(Base):
    """Тема из нескольких уроков (например, «Квадратные уравнения»)."""
    __tablename__ = "courses"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    title: Mapped[dict] = mapped_column(JSON)
    description: Mapped[dict] = mapped_column(JSON)
    sym: Mapped[str] = mapped_column(String(10))
    level: Mapped[str] = mapped_column(String(10), default="medium")  # easy | medium | hard
    grade: Mapped[int | None] = mapped_column(Integer, nullable=True)
    order: Mapped[int] = mapped_column(Integer, default=0)
    source: Mapped[str] = mapped_column(String(10), default="seed", server_default="seed")


class Lesson(Base):
    """Урок = навык из Knowledge Graph: теория, примеры, задания."""
    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    title: Mapped[dict] = mapped_column(JSON)
    minutes: Mapped[int] = mapped_column(Integer, default=15)
    theory: Mapped[dict] = mapped_column(JSON)    # {"kk": [строки], "ru": [строки]}
    examples: Mapped[list] = mapped_column(JSON)  # [{"q": str, "steps": [str], "note": {kk, ru}}]
    prereqs: Mapped[list] = mapped_column(JSON, default=list)  # slug'и базовых уроков
    order: Mapped[int] = mapped_column(Integer, default=0)
    source: Mapped[str] = mapped_column(String(10), default="seed", server_default="seed")  # seed | admin
    # Проверка теории учителем (лист skills, колонки teacher_ok / teacher_comment). Любая правка теории сбрасывает отметку.
    theory_ok: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    theory_ok_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    theory_ok_by: Mapped[int | None] = mapped_column(Integer, nullable=True)  # кто загрузил отметку (users.id)
    theory_comment: Mapped[str] = mapped_column(Text, default="", server_default="")


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), index=True)
    purpose: Mapped[str] = mapped_column(String(20))  # diagnostic | practice | verification
    question: Mapped[dict] = mapped_column(JSON)
    options: Mapped[list] = mapped_column(JSON)       # строка или {kk, ru}
    answer: Mapped[int] = mapped_column(Integer)
    # тип ошибки за каждым вариантом: "" у верного и неразмеченного; см. ERROR_KINDS
    option_errors: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")
    explanation: Mapped[dict] = mapped_column(JSON)
    source: Mapped[str] = mapped_column(String(10), default="seed", server_default="seed")  # seed | admin
    # Legacy math keeps the fields above. New content points at an immutable, reviewed version.
    content_version_id: Mapped[int | None] = mapped_column(
        ForeignKey("task_versions.id", use_alter=True, name="fk_tasks_content_version"), nullable=True)


class ContentSource(Base):
    __tablename__ = "content_sources"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # sha256 of the original bytes
    name: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(String(20))
    storage_key: Mapped[str] = mapped_column(Text)
    inventory: Mapped[dict] = mapped_column(JSON, default=dict)


class ContentAsset(Base):
    __tablename__ = "content_assets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # sha256 of derived bytes
    source_id: Mapped[str] = mapped_column(ForeignKey("content_sources.id"))
    storage_key: Mapped[str] = mapped_column(Text)
    mime: Mapped[str] = mapped_column(String(80))
    locator: Mapped[dict] = mapped_column(JSON)
    # Originals and solutions are never exposed by the student asset endpoint.
    visibility: Mapped[str] = mapped_column(String(20), default="private")
    published: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class LessonResource(Base):
    __tablename__ = "lesson_resources"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), index=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("content_sources.id"))
    title: Mapped[dict] = mapped_column(JSON)
    blocks: Mapped[dict] = mapped_column(JSON)  # {kk: [Block], ru: [Block]}
    provenance: Mapped[dict] = mapped_column(JSON)
    content_hash: Mapped[str] = mapped_column(String(64))
    review: Mapped[dict] = mapped_column(JSON, default=dict)
    published: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    order: Mapped[int] = mapped_column(Integer, default=0)


class TaskVersion(Base):
    __tablename__ = "task_versions"
    __table_args__ = (UniqueConstraint("task_id", "content_hash"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id"), index=True)
    content_hash: Mapped[str] = mapped_column(String(64))
    family: Mapped[str] = mapped_column(String(150), index=True)
    payload: Mapped[dict] = mapped_column(JSON)  # validated QuestionContent, including private answer_spec
    review: Mapped[dict] = mapped_column(JSON, default=dict)
    published: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class QuestionExposure(Base):
    """A family seen in a lesson, practice, test or Tutor cannot be fresh evidence again."""
    __tablename__ = "question_exposures"
    __table_args__ = (UniqueConstraint("user_id", "family"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    family: Mapped[str] = mapped_column(String(150))
    reason: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
