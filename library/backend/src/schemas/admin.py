"""Схемы админ-панели (CRM): статистика, пользователи, подписки."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------- statistics
class DailyPoint(BaseModel):
    day: date
    count: int


class NamedCount(BaseModel):
    id: int | None = None
    name: str
    count: int


class ContentCounts(BaseModel):
    cards: int
    qmj: int
    tests: int


class AdminStats(BaseModel):
    users_total: int
    users_active: int
    users_verified: int
    users_admins: int
    users_new_today: int
    users_new_7d: int
    users_new_30d: int

    subscriptions_total: int
    subscriptions_active: int
    subscriptions_expiring_7d: int
    subscriptions_expired: int
    users_with_active_subscription: int

    password_resets_pending: int

    content: ContentCounts
    registrations_daily: list[DailyPoint]
    subscriptions_by_subject: list[NamedCount]


# ---------------------------------------------------------------- users
class AdminUserListItem(BaseModel):
    id: int
    iin: str | None = None
    name: str
    phone: str | None = None
    is_active: bool
    is_verified: bool
    is_admin: bool
    is_superuser: bool
    created_at: datetime

    subscriptions_total: int = 0
    subscriptions_active: int = 0
    subscription_end_date: date | None = None

    model_config = ConfigDict(from_attributes=True)


class AdminUserListResponse(BaseModel):
    items: list[AdminUserListItem]
    total: int
    skip: int
    limit: int


class AdminUserActivity(BaseModel):
    cards: int
    qmj: int
    tests: int
    materials: int
    chats: int


class AdminSubscriptionItem(BaseModel):
    id: int
    user_id: int
    user_name: str | None = None
    user_phone: str | None = None
    user_iin: str | None = None
    subject_id: int
    subject_name: str | None = None
    institution_type_id: int
    institution_type_name: str | None = None
    end_date: date
    is_active: bool
    days_left: int
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class AdminSubscriptionListResponse(BaseModel):
    items: list[AdminSubscriptionItem]
    total: int
    skip: int
    limit: int


class AdminUserDetail(AdminUserListItem):
    updated_at: datetime | None = None
    terms_accepted_at: datetime | None = None
    terms_version: str | None = None

    activity: AdminUserActivity
    subscriptions: list[AdminSubscriptionItem]


class AdminUserUpdate(BaseModel):
    """Поля, которые админ может менять у пользователя."""

    is_active: bool | None = None
    is_verified: bool | None = None
    is_admin: bool | None = None


# ---------------------------------------------------------------- subscriptions
class AdminSubscriptionCreate(BaseModel):
    user_id: int
    subject_id: int
    institution_type_id: int
    end_date: date


class AdminSubscriptionUpdate(BaseModel):
    end_date: date | None = None
    subject_id: int | None = None
    institution_type_id: int | None = None


class AdminSubscriptionExtend(BaseModel):
    """Продление подписки на N месяцев от текущей даты окончания."""

    months: int = Field(ge=1, le=36)


# ---------------------------------------------------------------- password resets
class AdminPasswordResetItem(BaseModel):
    id: int
    user_id: int
    user_name: str | None = None
    user_phone: str | None = None
    iin: str | None = None
    status: str
    created_at: datetime
    review_due_at: datetime | None = None
    decided_at: datetime | None = None
    used_at: datetime | None = None
    is_overdue: bool = False
    has_document: bool = True

    model_config = ConfigDict(from_attributes=True)


class AdminPasswordResetListResponse(BaseModel):
    items: list[AdminPasswordResetItem]
    total: int
    skip: int
    limit: int


class AdminPasswordResetReject(BaseModel):
    """Причина не хранится в БД (отдельной колонки нет) - она попадает в лог."""

    reason: str | None = Field(default=None, max_length=300)


# ---------------------------------------------------------------- materials
class MaterialIssueItem(BaseModel):
    """Ашылмайтын материал: файлы жоқ немесе мазмұны мүлде жоқ."""

    card_id: int
    issue: str
    detail: str | None = None
    name: str
    window_id: int | None = None
    window_name: str | None = None
    grade: int | None = None
    subjects: list[str] = Field(default_factory=list)
    created_at: datetime


class MaterialIssueListResponse(BaseModel):
    items: list[MaterialIssueItem]
    total: int
    skip: int
    limit: int


class MaterialWindowCount(BaseModel):
    window_id: int | None = None
    window_name: str | None = None
    count: int


class MaterialHealthStats(BaseModel):
    total_cards: int
    healthy: int
    broken: int
    file_missing: int
    no_content: int
    by_window: list[MaterialWindowCount] = Field(default_factory=list)


class MaterialRescanResult(BaseModel):
    checked: int
    healthy: int
    total_issues: int
    file_missing: int
    no_content: int
