import re

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.rate_limit import rate_limit
from src.core.security import create_access_token, create_refresh_token, decode_token
from src.core.storage import save_identity_document
from src.db.session import get_db
from src.schemas.user import (
    MessageResponse,
    PasswordResetRequestResponse,
    PasswordResetStatusResponse,
    SendCodeRequest,
    Token,
    TokenRefresh,
    UserCreate,
    UserLogin,
    UserResponse,
    VerifyCodeRequest,
)
from src.services import password_reset_service, sms_service, user_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=MessageResponse)
async def register(
    user_data: UserCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(rate_limit("register", max_calls=5, window_seconds=600)),
):
    # Проверяем, существует ли пользователь с таким ИИН
    existing_user = await user_service.get_user_by_iin(db, user_data.iin)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пользователь с таким ИИН уже существует",
        )

    # Проверяем, существует ли пользователь с таким телефоном
    existing_phone = await user_service.get_user_by_phone(db, user_data.phone)
    if existing_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пользователь с таким номером телефона уже существует",
        )

    # Создаём пользователя (accept_terms уже провалидирован схемой UserCreate;
    # IP фиксируется как часть доказательства согласия с условиями)
    client_ip = request.client.host if request.client else None
    await user_service.create_user(db, user_data, ip_address=client_ip)

    return MessageResponse(message="Регистрация успешна. Пожалуйста, подтвердите номер телефона.")


@router.post("/login", response_model=Token)
async def login(
    credentials: UserLogin,
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(rate_limit("login", max_calls=10, window_seconds=300)),
):
    user = await user_service.authenticate_user(db, credentials.iin, credentials.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный ИИН или пароль",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Аккаунт деактивирован",
        )

    access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))

    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=Token)
async def refresh_token(token_data: TokenRefresh, db: AsyncSession = Depends(get_db)):
    payload = decode_token(token_data.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh token",
        )

    user_id = payload.get("sub")
    user = await user_service.get_user_by_id(db, int(user_id))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Пользователь не найден",
        )

    access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))

    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/send-code", response_model=MessageResponse)
async def send_verification_code(
    data: SendCodeRequest,
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(rate_limit("send-code", max_calls=3, window_seconds=600)),
):
    await sms_service.create_verification_code(db, data.phone, purpose="verify")
    return MessageResponse(message="Код отправлен на указанный номер")


@router.post("/verify-phone", response_model=MessageResponse)
async def verify_phone(
    data: VerifyCodeRequest,
    db: AsyncSession = Depends(get_db),
    _rate_limit: None = Depends(rate_limit("verify-phone", max_calls=10, window_seconds=300)),
):
    is_valid = await sms_service.verify_code(db, data.phone, data.code, purpose="verify")
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Неверный или истёкший код",
        )

    # Находим пользователя и верифицируем его
    user = await user_service.get_user_by_phone(db, data.phone)
    if user:
        await user_service.verify_user_phone(db, user)

    return MessageResponse(message="Номер телефона подтверждён")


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
