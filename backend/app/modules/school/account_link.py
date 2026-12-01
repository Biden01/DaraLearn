"""Привязка старого аккаунта Ustaz к аккаунту DaraLearn (DaraUstaz).

Учитель, у которого были оба аккаунта, после слияния получил два: свой DaraLearn (email)
и перенесённый из Ustaz (ИИН/телефон). Здесь он подтверждает паролем от Ustaz, что тот аккаунт
его, и всё из библиотеки (материалы, КМЖ, тесты, презентации, избранное, подписка) переезжает
к текущему аккаунту, а дубль удаляется. Ссылки ищем по внешним ключам схемы library — так
новые таблицы библиотеки подхватятся сами.
"""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import current_user, verify_password
from app.modules.leads.router import client_ip
from app.modules.school.auth import UserOut, check_login_rate
from app.modules.school.kz import normalize_phone
from app.modules.school.models import ClassMember, SchoolClass, User

router = APIRouter(prefix="/auth", tags=["auth"])

LINK_ROLES = ("teacher", "curator", "admin")


class LinkIn(BaseModel):
    login: str = Field(min_length=5, max_length=32)  # ИИН или телефон аккаунта Ustaz
    password: str = Field(max_length=128)


def _library_fks(db: Session) -> list[tuple[str, str]]:
    """(таблица, колонка) в схеме library, которые ссылаются на public.users."""
    rows = db.execute(text("""
        select c.conrelid::regclass::text, a.attname
          from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
          join pg_namespace n on n.oid = (select relnamespace from pg_class where oid = c.conrelid)
         where c.contype = 'f' and c.confrelid = 'public.users'::regclass and n.nspname = 'library'
    """)).all()
    return [(r[0], r[1]) for r in rows]


def _unique_cols(db: Session, table: str, col: str) -> list[list[str]]:
    """Уникальные ключи таблицы, в которые входит колонка (например PK card_favorites(user_id, card_id))."""
    rows = db.execute(text("""
        select array_agg(a.attname order by a.attnum)
          from pg_index i
          join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
         where i.indrelid = cast(:t as regclass) and i.indisunique
         group by i.indexrelid
    """), {"t": table}).all()
    return [list(r[0]) for r in rows if col in r[0]]


def move_library_data(db: Session, src: int, dst: int) -> dict[str, int]:
    """Переносит все строки библиотеки пользователя src на dst. Без commit."""
    moved: dict[str, int] = {}
    # подписка: одна на человека — оставляем самую позднюю дату окончания
    if db.execute(text("select to_regclass('library.platform_subscriptions')")).scalar():
        db.execute(text("""
            update library.platform_subscriptions d set end_date = greatest(d.end_date, s.end_date)
              from library.platform_subscriptions s where d.user_id = :dst and s.user_id = :src
        """), {"src": src, "dst": dst})
    for table, col in _library_fks(db):
        # строки, которые после переноса совпали бы по уникальному ключу с уже имеющимися, — дубли
        for cols in _unique_cols(db, table, col):
            others = [c for c in cols if c != col]
            match = " and ".join(f'd."{c}" = s."{c}"' for c in others) or "true"
            db.execute(text(f'delete from {table} s where s."{col}" = :src and exists '
                            f'(select 1 from {table} d where d."{col}" = :dst and {match})'),
                       {"src": src, "dst": dst})
        n = db.execute(text(f'update {table} set "{col}" = :dst where "{col}" = :src'),
                       {"src": src, "dst": dst}).rowcount
        if n:
            moved[f"{table}.{col}"] = n
    return moved


@router.post("/link-ustaz", response_model=UserOut)
def link_ustaz(payload: LinkIn, request: Request, user: User = Depends(current_user),
               db: Session = Depends(get_db)) -> User:
    check_login_rate(client_ip(request))
    if user.role not in LINK_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    if user.ustaz_id is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_linked")

    ident = payload.login.strip()
    phone = normalize_phone(ident)
    cond = User.iin == ident if ident.isdigit() and len(ident) == 12 else (User.phone == phone if phone else None)
    other = db.scalar(select(User).where(cond, User.id != user.id)) if cond is not None else None
    if not other or other.ustaz_id is None or not verify_password(payload.password, other.password_hash):
        # 400, а не 401: кабинет считает любой 401 истёкшей сессией и выходит
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_credentials")
    # дубль должен быть «пустым» аккаунтом Ustaz: без классов и учеников DaraLearn
    busy = db.scalar(select(SchoolClass.id).where(SchoolClass.teacher_id == other.id).limit(1)) or \
        db.scalar(select(ClassMember.id).where(ClassMember.user_id == other.id).limit(1))
    if busy or other.role not in ("teacher", "admin"):
        raise HTTPException(status.HTTP_409_CONFLICT, "other_account_in_use")

    move_library_data(db, other.id, user.id)
    fields = dict(iin=other.iin, phone=other.phone, ustaz_id=other.ustaz_id,
                  terms_accepted_at=other.terms_accepted_at, terms_version=other.terms_version,
                  terms_accepted_ip=other.terms_accepted_ip, library_admin=other.library_admin)
    db.delete(other)
    db.flush()  # освобождаем уникальные ИИН/телефон/ustaz_id
    for k, v in fields.items():
        if k == "library_admin":
            user.library_admin = user.library_admin or bool(v)
        elif getattr(user, k) is None:
            setattr(user, k, v)
    db.commit()
    db.refresh(user)
    return user
