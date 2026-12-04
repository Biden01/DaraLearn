import re

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.rate_limit import rate_limit
from src.core.storage import save_identity_document
from src.db.session import get_db
from src.schemas.user import (
    MessageResponse,
    PasswordResetRequestResponse,
    PasswordResetStatusResponse,
    UserResponse,
)
from src.services import password_reset_service, user_service

router = APIRouter(prefix="/auth", tags=["auth"])


# Регистрация, вход и обновление токена переехали на платформу DaraUstaz (DaraLearn):
#   POST /api/auth/register-teacher, POST /api/auth/login, POST /api/auth/logout.
# Старые адреса отвечают 410, чтобы закешированный фронтенд сразу понял, куда идти.
def _moved(new_path: str):
    async def handler():
        raise HTTPException(status_code=status.HTTP_410_GONE, detail={"moved_to": new_path})
    return handler


for _old, _new in (("/register", "/api/auth/register-teacher"), ("/login", "/api/auth/login"),
                   ("/refresh", "/api/auth/login"), ("/send-code", "/api/auth/register-teacher"),
                   ("/verify-phone", "/api/auth/register-teacher")):
    router.add_api_route(_old, _moved(_new), methods=["POST"], include_in_schema=False)


def _validate_iin(iin: str) -> None:
    if not re.match(r"^\d{12}$", iin):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ИИН должен содержать 12 цифр",
        )


def _validate_new_password(new_password: str, confirm_password: str) -> None:
    if len(new_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пароль должен содержать минимум 8 символов",
        )
    if not re.search(r"[A-Z]", new_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пароль должен содержать хотя бы одну заглавную букву",
        )
    if not re.search(r"[a-z]", new_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пароль должен содержать хотя бы одну строчную букву",
        )
    if not re.search(r"\d", new_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пароль должен содержать хотя бы одну цифру",
        )
    if new_password != confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пароли не совпадают",
        )


@router.post("/reset-password/request", response_model=PasswordResetRequestResponse)
async def request_password_reset(
    iin: str = Form(...),
    document: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(
        rate_limit("reset-password-request", max_calls=5, window_seconds=600)
    ),
):
    """Подать заявку на сброс пароля по ИИН и PDF документу, удостоверяющему
    личность. Заявку проверяет администратор в CRM: до его решения пароль
    сменить нельзя."""
    _validate_iin(iin)

    user = await user_service.get_user_by_iin(db, iin)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Пользователь с таким ИИН не найден",
        )

    try:
        document_path = await save_identity_document(document, iin)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    request = await password_reset_service.create_request(
        db, user_id=user.id, iin=iin, document_path=document_path
    )

    return PasswordResetRequestResponse(
        token=request.token,
        message="Заявка принята и отправлена на проверку администратору",
    )


@router.get("/reset-password/status/{token}", response_model=PasswordResetStatusResponse)
async def get_password_reset_status(
    token: str,
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(
        rate_limit("reset-password-status", max_calls=60, window_seconds=300)
    ),
):
    request = await password_reset_service.get_request_by_token(db, token)
    if not request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка не найдена",
        )

    messages = {
        "pending": "Заявка на рассмотрении у администратора",
        "approved": "Заявка одобрена, можно задать новый пароль",
        "rejected": "Заявка отклонена администратором",
        "completed": "Заявка уже использована",
    }
    return PasswordResetStatusResponse(
        status=request.status,
        message=messages.get(request.status, "Статус заявки неизвестен"),
    )


@router.post("/reset-password/confirm", response_model=MessageResponse)
async def confirm_password_reset(
    token: str = Form(...),
    new_password: str = Form(...),
    confirm_password: str = Form(...),
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(
        rate_limit("reset-password-confirm", max_calls=10, window_seconds=300)
    ),
):
    request = await password_reset_service.get_request_by_token(db, token)
    if not request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка не найдена",
        )

    if request.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Заявка уже использована",
        )
    if request.status == "rejected":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Заявка отклонена администратором",
        )
    if request.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Заявка ещё не одобрена администратором",
        )

    _validate_new_password(new_password, confirm_password)

    user = await user_service.get_user_by_id(db, request.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Пользователь не найден",
        )

    await user_service.update_user_password(db, user, new_password)
    await password_reset_service.complete_request(db, request)

    return MessageResponse(message="Пароль успешно изменён")
