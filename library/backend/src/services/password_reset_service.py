import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import Select, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.user import PasswordResetRequest, User

logger = logging.getLogger(__name__)

# Сколько времени даётся администратору на проверку заявки. Срок ни на что
# не влияет автоматически - он нужен только чтобы в CRM было видно, какие
# заявки уже просрочены.
REVIEW_SLA_MINUTES = 30

STATUS_PENDING = "pending"
STATUS_APPROVED = "approved"
STATUS_REJECTED = "rejected"
STATUS_COMPLETED = "completed"

STATUSES = (STATUS_PENDING, STATUS_APPROVED, STATUS_REJECTED, STATUS_COMPLETED)


async def create_request(
    db: AsyncSession, user_id: int, iin: str, document_path: str
) -> PasswordResetRequest:
    """Создаёт заявку на сброс пароля. Заявка ждёт решения администратора.

    Раньше заявка одобрялась сама через случайные 1-5 минут, и документ никто
    не смотрел: достаточно было указать чужой ИИН, приложить любой PDF и
    подождать - то есть это был готовый способ угона аккаунта.
    """
    request = PasswordResetRequest(
        token=uuid.uuid4().hex,
        user_id=user_id,
        iin=iin,
        document_path=document_path,
        status=STATUS_PENDING,
        approve_at=datetime.now(timezone.utc) + timedelta(minutes=REVIEW_SLA_MINUTES),
    )
    db.add(request)
    await db.commit()
    await db.refresh(request)
    return request


async def get_request_by_token(db: AsyncSession, token: str) -> PasswordResetRequest | None:
    result = await db.execute(
        select(PasswordResetRequest).where(PasswordResetRequest.token == token)
    )
    return result.scalar_one_or_none()


async def get_request_by_id(db: AsyncSession, request_id: int) -> PasswordResetRequest | None:
    result = await db.execute(
        select(PasswordResetRequest).where(PasswordResetRequest.id == request_id)
    )
    return result.scalar_one_or_none()


async def approve_request(
    db: AsyncSession, request: PasswordResetRequest, admin_id: int
) -> PasswordResetRequest:
    """Администратор проверил документ и разрешил смену пароля."""
    request.status = STATUS_APPROVED
    request.approved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(request)

    # Решения по заявкам на сброс пароля - самое чувствительное действие в
    # админке, поэтому пишем в лог, пока нет таблицы аудита.
    logger.info(
        "password reset request %s approved by admin %s (user_id=%s, iin=%s)",
        request.id, admin_id, request.user_id, request.iin,
    )
    return request


async def reject_request(
    db: AsyncSession,
    request: PasswordResetRequest,
    admin_id: int,
    reason: str | None = None,
) -> PasswordResetRequest:
    """Документ не подтверждает личность - заявка закрыта."""
    request.status = STATUS_REJECTED
    request.approved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(request)

    logger.info(
        "password reset request %s rejected by admin %s (user_id=%s, iin=%s, reason=%s)",
        request.id, admin_id, request.user_id, request.iin, reason or "-",
    )
    return request


async def complete_request(db: AsyncSession, request: PasswordResetRequest) -> PasswordResetRequest:
    request.status = STATUS_COMPLETED
    request.used_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(request)
    return request


# ------------------------------------------------------------------ админка
def _apply_filters(stmt: Select, status: str | None, search: str | None) -> Select:
    if status in STATUSES:
        stmt = stmt.where(PasswordResetRequest.status == status)

    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                PasswordResetRequest.iin.ilike(pattern),
                User.name.ilike(pattern),
                User.phone.ilike(pattern),
            )
        )

    return stmt


async def count_pending(db: AsyncSession) -> int:
    result = await db.execute(
        select(func.count())
        .select_from(PasswordResetRequest)
        .where(PasswordResetRequest.status == STATUS_PENDING)
    )
    return int(result.scalar() or 0)


async def list_requests(
    db: AsyncSession,
    status: str | None = None,
    search: str | None = None,
    skip: int = 0,
    limit: int = 25,
) -> tuple[list[tuple[PasswordResetRequest, User | None]], int]:
    count_stmt = (
        select(func.count(PasswordResetRequest.id))
        .select_from(PasswordResetRequest)
        .join(User, User.id == PasswordResetRequest.user_id, isouter=True)
    )
    total_result = await db.execute(_apply_filters(count_stmt, status, search))
    total = int(total_result.scalar() or 0)

    data_stmt = (
        select(PasswordResetRequest, User)
        .select_from(PasswordResetRequest)
        .join(User, User.id == PasswordResetRequest.user_id, isouter=True)
    )
    data_stmt = (
        _apply_filters(data_stmt, status, search)
        # Необработанные заявки - наверх, внутри статуса новые первыми
        .order_by(
            (PasswordResetRequest.status != STATUS_PENDING),
            PasswordResetRequest.created_at.desc(),
        )
        .offset(skip)
        .limit(limit)
    )

    rows = (await db.execute(data_stmt)).all()
    return [(request, user) for request, user in rows], total
