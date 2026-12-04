from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, String, func, literal, or_
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.db.base import Base


class User(Base):
    """Общий пользователь платформы DaraUstaz — таблица public.users, которой владеет DaraLearn.

    Сервис библиотеки работает под ролью library_svc с search_path = library, public,
    поэтому «users» здесь — public.users. Сервис только читает пользователей и меняет
    пароль, имя и телефон. Создаёт, удаляет и назначает роли DaraLearn (/api/auth/*).
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    iin: Mapped[str | None] = mapped_column(String(12), unique=True, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(15), unique=True, index=True, nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    hashed_password: Mapped[str] = mapped_column("password_hash", String(255), nullable=False)
    # student | teacher | curator | admin | parent — роль платформы, её меняет только DaraLearn
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    # модератор библиотеки (CRM): админ здесь, но не на платформе
    library_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Доказательство согласия с офертой/соглашением/политикой при регистрации.
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    terms_version: Mapped[str | None] = mapped_column(String(20), nullable=True)
    terms_accepted_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Старые флаги Ustaz поверх ролей платформы, чтобы не переписывать CRM и биллинг.
    @hybrid_property
    def is_admin(self) -> bool:
        return self.role == "admin" or bool(self.library_admin)

    @is_admin.inplace.setter
    def _is_admin_set(self, value: bool) -> None:
        # CRM выдаёт/снимает только модерацию библиотеки, роль платформы не трогает
        self.library_admin = bool(value)

    @is_admin.inplace.expression
    @classmethod
    def _is_admin_expr(cls):
        return or_(cls.role == "admin", cls.library_admin.is_(True))

    @hybrid_property
    def is_superuser(self) -> bool:
        return self.role == "admin"

    @is_superuser.inplace.expression
    @classmethod
    def _is_superuser_expr(cls):
        return cls.role == "admin"

    # Блокировок и SMS-подтверждения на платформе нет: все аккаунты активны.
    @hybrid_property
    def is_active(self) -> bool:
        return True

    @is_active.inplace.expression
    @classmethod
    def _is_active_expr(cls):
        return literal(True, Boolean)

    @hybrid_property
    def is_verified(self) -> bool:
        return True

    @is_verified.inplace.setter
    def _is_verified_set(self, value: bool) -> None:
        pass

    @is_verified.inplace.expression
    @classmethod
    def _is_verified_expr(cls):
        return literal(True, Boolean)

    @property
    def updated_at(self) -> datetime:
        return self.created_at

    @classmethod
    def in_library(cls):
        """Кого видит CRM библиотеки: учителя, кураторы и админы — не ученики и не родители."""
        return cls.role.in_(("teacher", "curator", "admin"))

    # Удаляет пользователей платформа; каскады заданы внешними ключами в БД.
    subscriptions = relationship("Subscribe", back_populates="user", passive_deletes=True)
    chat_conversations = relationship("ChatConversation", back_populates="user", passive_deletes=True)
    teaching_materials = relationship("TeachingMaterial", back_populates="user", passive_deletes=True)
    presentations = relationship("Presentation", back_populates="owner", passive_deletes=True)


class VerificationCode(Base):
    __tablename__ = "verification_codes"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    phone: Mapped[str] = mapped_column(String(15), index=True, nullable=False)
    code: Mapped[str] = mapped_column(String(6), nullable=False)
    purpose: Mapped[str] = mapped_column(String(20), nullable=False)  # "register", "reset_password"
    is_used: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class PasswordResetRequest(Base):
    """Заявка на сброс пароля по ИИН + PDF документу, удостоверяющему личность.

    Заявку рассматривает администратор в CRM (/crm/password-resets).
    Раньше она одобрялась сама по таймеру `approve_at`, и документ никто
    не смотрел - достаточно было указать чужой ИИН и приложить любой PDF.
    Теперь `approve_at` не влияет ни на что, кроме отметки "просрочено"
    в очереди модерации.
    """

    __tablename__ = "password_reset_requests"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    iin: Mapped[str] = mapped_column(String(12), nullable=False)
    document_path: Mapped[str] = mapped_column(String(500), nullable=False)
    # "pending" -> "approved" -> "completed"
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    approve_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
