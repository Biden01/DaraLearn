"""Перенос пользователей Ustaz в общую таблицу users DaraLearn.

Запуск (из backend/):
    USTAZ_DATABASE_URL=postgresql://postgres:...@ustazon_db:5432/ustazon \
    python -m scripts.import_ustaz_users [--dry-run]

Правила:
- все пользователи Ustaz становятся учителями (role=teacher), вход по ИИН + старому паролю;
- старые Django-хеши pbkdf2 переносятся как есть и при первом входе меняются на bcrypt;
- скрипт идемпотентный: повторный запуск обновляет записи по ustaz_id, а не дублирует;
- если ИИН или телефон уже заняты пользователем DaraLearn, запись пропускается и попадает в отчёт.
"""
import argparse
import os
import sys

import psycopg
from sqlalchemy import select

from app import models  # noqa: F401  регистрирует все таблицы
from app.core.db import SessionLocal
from app.modules.school.models import User


def load_ustaz(dsn: str) -> list[dict]:
    with psycopg.connect(dsn) as conn, conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
        cur.execute(
            "select id, iin, name, phone, hashed_password, is_admin, is_superuser,"
            " created_at, terms_accepted_at, terms_version from users order by id"
        )
        return cur.fetchall()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    dsn = os.environ.get("USTAZ_DATABASE_URL")
    if not dsn:
        print("USTAZ_DATABASE_URL не задан", file=sys.stderr)
        return 2

    rows = load_ustaz(dsn)
    created = updated = 0
    skipped: list[str] = []
    admins: list[str] = []

    with SessionLocal() as db:
        by_ustaz = {u.ustaz_id: u for u in db.scalars(select(User).where(User.ustaz_id.is_not(None)))}
        taken_iin = {u.iin: u.id for u in db.scalars(select(User).where(User.iin.is_not(None)))}
        taken_phone = {u.phone: u.id for u in db.scalars(select(User).where(User.phone.is_not(None)))}

        for r in rows:
            if r["is_admin"] or r["is_superuser"]:
                admins.append(f"ustaz_id={r['id']} {r['name']}")
            user = by_ustaz.get(r["id"])
            own_id = user.id if user else None
            if taken_iin.get(r["iin"], own_id) != own_id:
                skipped.append(f"ustaz_id={r['id']}: ИИН уже занят")
                continue
            phone = r["phone"] if taken_phone.get(r["phone"], own_id) == own_id else None

            if user is None:
                # пароль переносим только при создании: повторный запуск не затирает
                # пароль, который человек мог уже сменить в DaraLearn
                user = User(ustaz_id=r["id"], role="teacher", lang="kk", grade=8,
                            created_at=r["created_at"], password_hash=r["hashed_password"])
                db.add(user)
                created += 1
            else:
                updated += 1
            user.iin = r["iin"]
            user.phone = phone
            user.name = (r["name"] or "").strip()[:200] or "Мұғалім"
            user.terms_accepted_at = r["terms_accepted_at"]
            user.terms_version = r["terms_version"]
            taken_iin[r["iin"]] = user.id
            if phone:
                taken_phone[phone] = user.id

        if args.dry_run:
            db.rollback()
        else:
            db.commit()

    print(f"Ustaz: {len(rows)} | создано: {created} | обновлено: {updated} | пропущено: {len(skipped)}"
          f"{' (dry-run, ничего не записано)' if args.dry_run else ''}")
    for s in skipped[:50]:
        print("  пропуск:", s)
    if admins:
        print("Админы Ustaz (перенесены как teacher, роль admin выдать вручную при необходимости):")
        for a in admins:
            print("  ", a)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
