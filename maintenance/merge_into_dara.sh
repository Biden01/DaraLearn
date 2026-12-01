#!/usr/bin/env bash
# DaraUstaz: перенос библиотеки Ustaz в общую базу платформы (схема library).
#
#   USTAZ_DUMP=/path/ustazon.dump  \            # pg_dump -Fc базы Ustaz (финальный, при остановленном сервисе)
#   DB_CONTAINER=daralearn-db-1 DB_NAME=daralearn DB_USER=daralearn \
#   LIBRARY_SVC_PASSWORD=... \
#   ./maintenance/merge_into_dara.sh
#
# Перед запуском пользователи Ustaz уже должны быть в public.users:
#   python -m scripts.import_ustaz_users --sync-passwords   (в DaraLearn)
# Скрипт ничего не меняет в базе Ustaz. При ошибке на шаге 3 транзакция откатывается;
# схему library после ошибки на шаге 2 удалите вручную: DROP SCHEMA library CASCADE.
set -euo pipefail

: "${USTAZ_DUMP:?нужен USTAZ_DUMP}"
: "${LIBRARY_SVC_PASSWORD:?нужен LIBRARY_SVC_PASSWORD}"
DB_CONTAINER=${DB_CONTAINER:-daralearn-db-1}
DB_NAME=${DB_NAME:-daralearn}
DB_USER=${DB_USER:-daralearn}
STAGE=ustaz_stage_$$
HERE="$(cd "$(dirname "$0")" && pwd)"

psql_db() { docker exec -i "$DB_CONTAINER" psql -U "$DB_USER" -v ON_ERROR_STOP=1 -qAt "$@"; }

if [ "$(psql_db -d "$DB_NAME" -c "select count(*) from pg_namespace where nspname='library'")" != "0" ]; then
  echo "В $DB_NAME уже есть схема library — перенос уже был? Остановлено." >&2
  exit 1
fi
t0=$(date +%s)

echo "==> 1. Дамп Ustaz во временную базу $STAGE и схему library"
psql_db -d postgres -c "create database $STAGE"
trap 'psql_db -d postgres -c "drop database if exists $STAGE" >/dev/null' EXIT
docker exec -i "$DB_CONTAINER" pg_restore -U "$DB_USER" -d "$STAGE" --no-owner --no-acl < "$USTAZ_DUMP"
psql_db -d "$STAGE" -c "alter schema public rename to library" -c "create schema public"

echo "==> 2. Схема library в $DB_NAME"
docker exec "$DB_CONTAINER" sh -c "pg_dump -U '$DB_USER' -Fc -n library '$STAGE' | pg_restore -U '$DB_USER' -d '$DB_NAME' --no-owner --no-acl"

echo "==> 3. Перепривязка пользователей, роль library_svc (одна транзакция)"
docker exec -i "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 --single-transaction -q \
  -v svc_password="$LIBRARY_SVC_PASSWORD" < "$HERE/merge_into_dara.sql"
psql_db -d "$DB_NAME" -c "analyze"

echo "==> 4. Сверка"
bad=0
for t in $(psql_db -d "$STAGE" -c "select tablename from pg_tables where schemaname='library' and tablename<>'users' order by 1"); do
  a=$(psql_db -d "$STAGE" -c "select count(*) from library.\"$t\"")
  b=$(psql_db -d "$DB_NAME" -c "select count(*) from library.\"$t\"")
  [ "$a" = "$b" ] || { echo "  РАСХОЖДЕНИЕ $t: было $a, стало $b"; bad=1; }
done
users=$(psql_db -d "$STAGE" -c "select count(*) from library.users")
linked=$(psql_db -d "$DB_NAME" -c "select count(*) from public.users where ustaz_id is not null")
echo "  пользователей Ustaz: $users, в платформе с ustaz_id: $linked"
psql_db -d "$DB_NAME" -c "select 'карточки', count(*) from library.cards union all select 'КМЖ', count(*) from library.qmj union all select 'избранное', count(*) from library.card_favorites"
[ "$bad" = 0 ] || { echo "Сверка не сошлась" >&2; exit 1; }
echo "Готово за $(( $(date +%s) - t0 )) с"
