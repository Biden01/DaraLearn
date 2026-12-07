"""Регистрация, вход и профиль ученика."""
import re
import time
from datetime import datetime, timezone
from collections import defaultdict, deque
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import (clear_session, current_user, hash_password, needs_rehash, require_role, session_impersonator,
                               set_session, verify_password)
from app.modules.leads.router import client_ip
from app.modules.school.access import get_student, new_code
from app.modules.school.invites import apply_invite, find_invite
from app.modules.school.kz import iin_checksum_ok, normalize_phone
from app.modules.decisions.models import AuditLog
from app.modules.school.models import ClassMember, ParentLink, SchoolClass, User

router = APIRouter(prefix="/auth", tags=["auth"])

# Защита от перебора — отдельные счётчики, в памяти процесса (окно 10 минут):
#   вход — только НЕВЕРНЫЕ пароли: 10 на аккаунт и 30 на IP (школа выходит в интернет с одного IP);
#   регистрация — свой счётчик: созданные аккаунты и «уже занято», ошибки заполнения формы не считаются;
#   сброс пароля — каждая заявка. Регистрация никогда не блокирует вход, и наоборот.
LOGIN_LIMIT = 10        # неверных паролей на один аккаунт
LOGIN_IP_LIMIT = 30     # неверных паролей с одного IP
REG_LIMIT = 15          # регистраций/«занято» с одного IP
LOGIN_WINDOW = 600      # секунд
_attempts: dict[str, deque[float]] = defaultdict(deque)


def _over(key: str, limit: int) -> bool:
    now = time.monotonic()
    q = _attempts[key]
    while q and now - q[0] > LOGIN_WINDOW:
        q.popleft()
    return len(q) >= limit


def _check(key: str, limit: int) -> None:
    if _over(key, limit):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts")


def _hit(*keys: str) -> None:
    now = time.monotonic()
    for k in keys:
        _attempts[k].append(now)


def check_login_rate(ip: str, kind: str = "reset", limit: int = LOGIN_LIMIT) -> None:
    """Каждый вызов — попытка (сброс пароля и т. п.)."""
    _check(f"{kind}:{ip}", limit)
    _hit(f"{kind}:{ip}")


def _taken(ip: str, code: str) -> HTTPException:
    """«Уже занято» тоже считаем — иначе можно перебирать, какие ИИН/почты зарегистрированы."""
    _hit(f"reg:{ip}")
    return HTTPException(status.HTTP_409_CONFLICT, code)


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    grade: int = Field(default=8, ge=5, le=11)
    lang: Literal["kk", "ru"] = "kk"
    code: str = Field(default="", max_length=12)  # код приглашения (необязательно)


class LoginIn(BaseModel):
    # email или логин ученика; поле email оставлено для совместимости
    login: str = Field(default="", max_length=320)
    email: str = Field(default="", max_length=320)
    password: str = Field(max_length=128)


class RegisterTeacherIn(BaseModel):
    """Регистрация учителя библиотеки DaraUstaz: по ИИН и телефону, как было в Ustaz."""
    iin: str = Field(min_length=12, max_length=12)
    phone: str = Field(min_length=10, max_length=20)
    name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    accept_terms: bool
    lang: Literal["kk", "ru"] = "kk"


class PasswordIn(BaseModel):
    old: str = Field(max_length=128)
    new: str = Field(min_length=8, max_length=128)


class CodeIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class RegisterParentIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    lang: Literal["kk", "ru"] = "kk"
    family_code: str = Field(min_length=4, max_length=8)


class FamilyCodeIn(BaseModel):
    family_code: str = Field(min_length=4, max_length=8)


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    grade: int | None = Field(default=None, ge=5, le=11)
    lang: Literal["kk", "ru"] | None = None
    weekly_goal: int | None = Field(default=None, ge=5, le=300)
    gender: Literal["f", "m"] | None = None
    avatar: str | None = Field(default=None, pattern=r"^[gb]\d{2}$")


class UserOut(BaseModel):
    id: int
    email: str | None
    login: str | None
    phone: str | None = None  # учителя DaraUstaz входят по телефону/ИИН — показываем в профиле
    iin: str | None = None  # свой ИИН — для сообщения менеджеру в WhatsApp
    ustaz_linked: bool = False
    library_admin: bool = False  # модератор DaraUstaz — видит «Админку DaraUstaz»
    school_id: int | None
    must_change_password: bool
    name: str
    grade: int
    lang: str
    role: str
    weekly_goal: int
    gender: str | None = None
    avatar: str | None = None
    impersonator: str | None = None  # имя админа, если он смотрит кабинет глазами этого пользователя

    model_config = {"from_attributes": True}


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    ip = client_ip(request)
    _check(f"reg:{ip}", REG_LIMIT)
    email = payload.email.lower()
    if db.scalar(select(func.count()).select_from(User).where(User.email == email)):
        raise _taken(ip, "email_taken")
    _hit(f"reg:{ip}")
    inv = find_invite(db, payload.code) if payload.code.strip() else None
    user = User(email=email, password_hash=hash_password(payload.password), name=payload.name.strip(),
                grade=payload.grade, lang=payload.lang,
                role="admin" if email in [e.lower() for e in settings.admin_emails] else "student")
    db.add(user)
    db.flush()
    if inv:
        apply_invite(db, user, inv)
    db.commit()
    set_session(response, user.id)
    return user


def _strong(pw: str) -> bool:
    return bool(re.search(r"[A-Z]", pw) and re.search(r"[a-z]", pw) and re.search(r"\d", pw))


def _can_reclaim(u: User, phone: str | None) -> bool:
    """Старый аккаунт Ustaz (на новой платформе ни разу не входили — Django-хеш) и телефон совпадает с базой."""
    return (u.role == "teacher" and needs_rehash(u.password_hash) and bool(u.phone) and bool(phone)
            and normalize_phone(u.phone) == phone)


def _set_password(db: Session, u: User, pw: str, ip: str, terms: bool = False) -> None:
    u.password_hash = hash_password(pw)
    u.must_change_password = False
    if terms:
        u.terms_accepted_at, u.terms_version, u.terms_accepted_ip = datetime.now(timezone.utc), settings.terms_version, ip[:45]
    db.add(AuditLog(actor_id=u.id, action="auth.reclaim", entity="user", entity_id=u.id, data={"ip": ip[:45]}))
    db.commit()


class PhoneResetIn(BaseModel):
    iin: str = Field(min_length=12, max_length=12)
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=8, max_length=128)


@router.post("/reset-by-phone", response_model=UserOut)
def reset_by_phone(payload: PhoneResetIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    """«Забыли пароль?» для учителей старого Ustaz: ИИН + телефон из базы → новый пароль и сразу вход.
    Аккаунтам, уже входившим на новую платформу, — только по документу или через менеджера."""
    ip = client_ip(request)
    _check(f"reset:{ip}", LOGIN_LIMIT)
    if not _strong(payload.password):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "weak_password")
    u = db.scalar(select(User).where(User.iin == payload.iin.strip()))
    if not u or not _can_reclaim(u, normalize_phone(payload.phone)):
        _hit(f"reset:{ip}")
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no_match")
    _set_password(db, u, payload.password, ip)
    set_session(response, u.id)
    return u


@router.post("/register-teacher", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_teacher(payload: RegisterTeacherIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    ip = client_ip(request)
    _check(f"reg:{ip}", REG_LIMIT)
    if not payload.accept_terms:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "terms_required")
    if not iin_checksum_ok(payload.iin):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_iin")
    phone = normalize_phone(payload.phone)
    if not phone:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_phone")
    pw = payload.password
    if not _strong(pw):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "weak_password")
    old = db.scalar(select(User).where(User.iin == payload.iin))
    if old:
        # Учитель со старого Ustaz забыл пароль и пытается зарегистрироваться: ИИН и телефон совпадают —
        # это его аккаунт, просто меняем пароль (новый аккаунт не создаём).
        if _can_reclaim(old, phone):
            _hit(f"reg:{ip}")
            _set_password(db, old, pw, ip, terms=True)
            set_session(response, old.id)
            response.status_code = status.HTTP_200_OK
            return old
        raise _taken(ip, "iin_taken")
    if db.scalar(select(func.count()).select_from(User).where(User.phone == phone)):
        raise _taken(ip, "phone_taken")
    _hit(f"reg:{ip}")
    user = User(iin=payload.iin, phone=phone, name=payload.name.strip(), password_hash=hash_password(pw),
                role="teacher", lang=payload.lang, terms_accepted_at=datetime.now(timezone.utc),
                terms_version=settings.terms_version, terms_accepted_ip=ip[:45])
    db.add(user)
    db.commit()
    set_session(response, user.id)
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    ip = client_ip(request)
    ident = (payload.login or payload.email).strip().lower()
    _check(f"login:{ip}", LOGIN_IP_LIMIT)
    _check(f"acc:{ident}", LOGIN_LIMIT)
    # Вход строго по ИИН. Логин/email — только у аккаунтов без ИИН (сотрудники, ученики из выгрузки школы):
    # у кого ИИН есть, тот входит только по нему; телефон для входа больше не принимается.
    if ident.isdigit() and len(ident) == 12:
        cond = User.iin == ident
    else:
        cond = ((User.email == ident) | (User.login == ident)) & User.iin.is_(None)
    user = db.scalar(select(User).where(cond))
    if not user or not verify_password(payload.password, user.password_hash):
        _hit(f"login:{ip}", f"acc:{ident}")
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_credentials")
    if needs_rehash(user.password_hash):
        # старый Django-хеш из Ustaz: переводим на bcrypt, пока знаем пароль
        user.password_hash = hash_password(payload.password)
        db.commit()
    set_session(response, user.id)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> None:
    clear_session(response)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user), imp: int | None = Depends(session_impersonator),
       db: Session = Depends(get_db)) -> UserOut:
    out = UserOut.model_validate(user)
    admin = db.get(User, imp) if imp else None
    if admin and admin.role == "admin":
        out.impersonator = admin.name
        out.must_change_password = False  # админ смотрит, а не входит: экран смены пароля не показываем
    return out


# --- «Смотреть как»: админ открывает кабинет любой роли (или конкретного человека) и возвращается обратно ---
VIEW_ROLES = ("student", "teacher", "curator", "parent")


class ViewAsIn(BaseModel):
    role: Literal["student", "teacher", "curator", "parent"] | None = None
    user_id: int | None = None


def _real_admin(user: User = Depends(current_user), imp: int | None = Depends(session_impersonator),
                db: Session = Depends(get_db)) -> User:
    """Настоящий админ сессии: сам пользователь или админ, который сейчас смотрит «как» кто-то."""
    admin = db.get(User, imp) if imp else user
    if not admin or admin.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    return admin


def _sample_user(db: Session, role: str) -> User | None:
    """Показательный пользователь роли: сначала демо-аккаунты, потом те, у кого есть классы/дети, потом самый старый."""
    demo = func.lower(func.coalesce(User.email, "") + " " + func.coalesce(User.login, "") + " " + User.name).like("%demo%")
    linked = (select(ParentLink.id).where(ParentLink.parent_id == User.id) if role == "parent"
              else select(ClassMember.id).where(ClassMember.user_id == User.id)).exists()
    return db.scalar(select(User).where(User.role == role)
                     .order_by(demo.desc(), linked.desc(), User.id).limit(1))


@router.post("/view-as", response_model=UserOut)
def view_as(payload: ViewAsIn, response: Response, admin: User = Depends(_real_admin),
            db: Session = Depends(get_db)) -> UserOut:
    if payload.user_id:
        target = db.get(User, payload.user_id)
        if not target:
            raise HTTPException(status.HTTP_404_NOT_FOUND)
    elif payload.role:
        target = _sample_user(db, payload.role)
        if not target:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "no_user_with_role")
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "role_or_user_required")
    if target.role not in VIEW_ROLES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "cannot_view_as_admin")
    db.add(AuditLog(actor_id=admin.id, action="auth.view_as", entity="user", entity_id=target.id, data={"role": target.role}))
    db.commit()
    set_session(response, target.id, imp=admin.id)
    out = UserOut.model_validate(target)
    out.impersonator = admin.name
    out.must_change_password = False
    return out


@router.post("/view-as/stop", response_model=UserOut)
def view_as_stop(response: Response, admin: User = Depends(_real_admin)) -> User:
    set_session(response, admin.id)
    return admin


@router.patch("/me", response_model=UserOut)
def update_me(payload: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(user, k, v.strip() if isinstance(v, str) else v)
    db.add(user)
    db.commit()
    return user


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(payload: PasswordIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    if not verify_password(payload.old, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_password")
    user.password_hash = hash_password(payload.new)
    user.must_change_password = False
    db.commit()


@router.post("/join", response_model=UserOut)
def join(payload: CodeIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
    """Вступить в класс или школу по коду уже после регистрации."""
    apply_invite(db, user, find_invite(db, payload.code))
    db.commit()
    return user


@router.get("/me/classes")
def my_classes(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(select(SchoolClass, User.name).join(ClassMember, ClassMember.class_id == SchoolClass.id)
                      .outerjoin(User, User.id == SchoolClass.teacher_id)
                      .where(ClassMember.user_id == user.id)).all()
    return [{"id": c.id, "name": c.name, "grade": c.grade, "subject": c.subject, "teacher": t} for c, t in rows]


def _link_child(db: Session, parent: User, code: str) -> None:
    student = db.scalar(select(User).where(User.family_code == code.strip().upper(), User.role == "student"))
    if not student:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_family_code")
    exists = db.scalar(select(ParentLink).where(ParentLink.parent_id == parent.id, ParentLink.student_id == student.id))
    if not exists:
        db.add(ParentLink(parent_id=parent.id, student_id=student.id))


@router.post("/register-parent", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_parent(payload: RegisterParentIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    """Регистрация родителя: сразу привязывается к ученику по его коду (см. /auth/family-code)."""
    ip = client_ip(request)
    _check(f"reg:{ip}", REG_LIMIT)
    email = payload.email.lower()
    if db.scalar(select(func.count()).select_from(User).where(User.email == email)):
        raise _taken(ip, "email_taken")
    _hit(f"reg:{ip}")
    user = User(email=email, password_hash=hash_password(payload.password), name=payload.name.strip(),
                lang=payload.lang, role="parent")
    db.add(user)
    db.flush()
    _link_child(db, user, payload.family_code)
    db.commit()
    set_session(response, user.id)
    return user


@router.get("/family-code/{student_id}")
def family_code(student_id: int, user: User = Depends(require_role("teacher", "curator")),
                db: Session = Depends(get_db)) -> dict:
    """Код ученика для привязки родителя. Его видит учитель (куратор, админ) и передаёт родителю.
    Создаётся при первом запросе и больше не меняется."""
    student = get_student(db, user, student_id)
    if student.role != "student":
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if not student.family_code:
        code = new_code(6)
        while db.scalar(select(User).where(User.family_code == code)):
            code = new_code(6)
        student.family_code = code
        db.commit()
    return {"code": student.family_code}


@router.post("/parent/link", status_code=status.HTTP_204_NO_CONTENT)
def parent_link(payload: FamilyCodeIn, user: User = Depends(require_role("parent")), db: Session = Depends(get_db)) -> None:
    """Привязать ещё одного ребёнка к уже существующему родительскому аккаунту."""
    _link_child(db, user, payload.family_code)
    db.commit()


@router.get("/me/children")
def my_children(user: User = Depends(require_role("parent")), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(select(User.id, User.name, User.grade).join(ParentLink, ParentLink.student_id == User.id)
                      .where(ParentLink.parent_id == user.id).order_by(User.name)).all()
    return [{"id": r.id, "name": r.name, "grade": r.grade} for r in rows]
