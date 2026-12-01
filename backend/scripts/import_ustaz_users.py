"""Перенос пользователей Ustaz в общую таблицу users DaraUstaz (основа — DaraLearn).

Запуск (из backend/):
    USTAZ_DATABASE_URL=postgresql://postgres:...@ustazon_db:5432/ustazon \
    python -m scripts.import_ustaz_users [--dry-run] [--sync-passwords] [--report skipped.csv] [--allow-skips]

Правила:
- все пользователи Ustaz становятся учителями (role=teacher), вход по ИИН или телефону и старому паролю;
- админы Ustaz получают role=admin и library_admin (решение владельца, 2026-12-01);
- старые Django-хеши pbkdf2 переносятся как есть и при первом входе меняются на bcrypt;
- телефоны приводятся к +7XXXXXXXXXX; неполные номера и дубли после приведения не переносятся
  (человек входит по ИИН), они попадают в отчёт;
- скрипт идемпотентный: повторный запуск обновляет записи по ustaz_id, а не дублирует;
- без --sync-passwords пароль ставится только при создании. С --sync-passwords (ночь переключения)
  пароль берётся из Ustaz — кроме случая, когда в Ustaz ещё старый pbkdf2, а у нас уже bcrypt
  (человек вошёл в DaraUstaz тем же паролем, и хеш просто обновился);
- если ИИН уже занят пользователем DaraLearn, запись пропускается; при пропусках код выхода 1,
  если не указан --allow-skips.
"""
import argparse
import csv
import os
import sys

import psycopg
from sqlalchemy import select

from app import models  # noqa: F401  регистрирует все таблицы
from app.core.db import SessionLocal
from app.modules.school.kz import normalize_phone
from app.modules.school.models import User


def load_ustaz(dsn: str) -> list[dict]:
    with psycopg.connect(dsn) as conn, conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
        cur.execute(
            "select id, iin, name, phone, hashed_password, is_admin, is_superuser,"
            " created_at, terms_accepted_at, terms_version, terms_accepted_ip from users order by id"
        )
        return cur.fetchall()


def keep_ours(ours: str, theirs: str) -> bool:
    """При --sync-passwords оставляем свой хеш, только если Ustaz ещё на старом pbkdf2, а у нас bcrypt."""
    return theirs.startswith("pbkdf2_sha256$") and not ours.startswith("pbkdf2_sha256$")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--sync-passwords", action="store_true")
    ap.add_argument("--report", default="", help="CSV с пропусками и неперенесёнными телефонами")
    ap.add_argument("--allow-skips", action="store_true")
    args = ap.parse_args()

    dsn = os.environ.get("USTAZ_DATABASE_URL")
    if not dsn:
        print("USTAZ_DATABASE_URL не задан", file=sys.stderr)
        return 2

    rows = load_ustaz(dsn)
    created = updated = synced = admins = 0
    report: list[tuple[int, str, str]] = []  # ustaz_id, что случилось, подробность
    skipped = 0

    with SessionLocal() as db:
        by_ustaz = {u.ustaz_id: u for u in db.scalars(select(User).where(User.ustaz_id.is_not(None)))}
        taken_iin = {u.iin: u.id for u in db.scalars(select(User).where(User.iin.is_not(None)))}
        taken_phone = {u.phone: u.id for u in db.scalars(select(User).where(User.phone.is_not(None)))}

        for r in rows:
            user = by_ustaz.get(r["id"])
            own_id = user.id if user else None
            if taken_iin.get(r["iin"], own_id) != own_id:
                report.append((r["id"], "skipped", "ИИН уже занят пользователем DaraLearn"))
                skipped += 1
                continue

            phone = normalize_phone(r["phone"])
            if r["phone"] and not phone:
                report.append((r["id"], "phone_dropped", "неполный номер"))
            elif phone and taken_phone.get(phone, own_id) != own_id:
                report.append((r["id"], "phone_dropped", "номер уже у другого пользователя"))
                phone = None

            is_admin = bool(r["is_admin"] or r["is_superuser"])
            if user is None:
                user = User(ustaz_id=r["id"], role="admin" if is_admin else "teacher", lang="kk", grade=8,
                            created_at=r["created_at"], password_hash=r["hashed_password"])
                db.add(user)
                created += 1
            else:
                updated += 1
                if args.sync_passwords and user.password_hash != r["hashed_password"] \
                        and not keep_ours(user.password_hash, r["hashed_password"]):
                    user.password_hash = r["hashed_password"]
                    synced += 1
                if is_admin and user.role == "teacher":
                    user.role = "admin"
            if is_admin:
                user.library_admin = True
                admins += 1
            user.iin = r["iin"]
            user.phone = phone
            user.name = (r["name"] or "").strip()[:200] or "Мұғалім"
            user.terms_accepted_at = r["terms_accepted_at"]
            user.terms_version = r["terms_version"]
            user.terms_accepted_ip = (r["terms_accepted_ip"] or None) and str(r["terms_accepted_ip"])[:45]
            db.flush()
            taken_iin[r["iin"]] = user.id
            if phone:
                taken_phone[phone] = user.id

        if args.dry_run:
            db.rollback()
        else:
            db.commit()

    print(f"Ustaz: {len(rows)} | создано: {created} | обновлено: {updated} | пароли из Ustaz: {synced}"
          f" | админы: {admins} | пропущено: {skipped}"
          f" | без телефона: {sum(1 for x in report if x[1] == 'phone_dropped')}"
          f"{' (dry-run, ничего не записано)' if args.dry_run else ''}")
    if args.report:
        with open(args.report, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["ustaz_id", "status", "detail"])
            w.writerows(report)
        print("Отчёт:", args.report)
    for x in [x for x in report if x[1] == "skipped"][:50]:
        print("  пропуск:", x)
    return 1 if skipped and not args.allow_skips else 0


if __name__ == "__main__":
    raise SystemExit(main())
