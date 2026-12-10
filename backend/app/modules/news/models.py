from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class News(Base):
    """Новости платформы: что нового, новые функции, обновления. Пишет админ в разделе «Жаңалықтар»,
    видят все роли из audience (пусто — все)."""
    __tablename__ = "news"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")  # markdown
    kind: Mapped[str] = mapped_column(String(10), default="news")  # news | feature | update
    audience: Mapped[list] = mapped_column(JSON, default=list)  # роли; [] — все
    image: Mapped[str | None] = mapped_column(String(300))  # баннер: uploads/images/… — карусель сверху «Жаңалықтар»
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    published: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)  # от неё — «новое»
    author_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class NewsSeen(Base):
    """Когда пользователь последний раз открывал «Жаңалықтар» — от этого считается бейдж непрочитанных."""
    __tablename__ = "news_seen"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Tutorial(Base):
    """Видеоуроки «Как пользоваться DaraUstaz» (пункт меню под «Жаңалықтар»): ссылка на YouTube/Vimeo или .mp4.
    video_url_mobile — необязательная вертикальная версия 9:16: её показывают на телефоне.
    Добавляет админ, видят учителя, кураторы и админы."""
    __tablename__ = "tutorials"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    video_url: Mapped[str] = mapped_column(String(500))
    video_url_mobile: Mapped[str | None] = mapped_column(String(500), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    published: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
