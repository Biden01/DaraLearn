#!/usr/bin/env bash
# Деплой на прод: собирает фронтенд, выкладывает его в /var/www/daralearn.kz
# и пересобирает/перезапускает бэкенд. Запуск от era (без sudo): ./deploy/deploy.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_ROOT=/var/www/daralearn.kz

cd "$ROOT"
[ -f .env ] || { echo "Нет файла .env (см. .env.example)"; exit 1; }

echo "==> Сборка фронтенда"
# Сборка от владельца каталога (а не root внутри контейнера), иначе в dist/ и
# node_modules/ появляются root-файлы и rsync/npm от era потом падают.
OWNER="$(stat -c %u:%g "$ROOT/frontend")"
# Монтируем весь репозиторий: фронтенд импортирует docs/*.md (страница «План» в админке).
docker run --rm --user "$OWNER" -e HOME=/tmp -v "$ROOT:/repo" -w /repo/frontend node:20-alpine \
  sh -c "npm ci --no-audit --no-fund || npm install --no-audit --no-fund; npm run build"

# Папки для bind-mount создаём сами ДО запуска контейнеров: иначе Docker создаст их от root,
# и rsync от era потом не сможет туда писать (так сломался первый деплой монорепо 04.12).
mkdir -p "$ROOT/library/data/media" "$ROOT/library/data/uploads"

echo "==> Бэкенд"
docker compose build -q
docker compose up -d db
# Бэкенд платформы (uid/группа 10001 — на хосте свободны) пишет в файлы библиотеки: даём его группе запись в КАТАЛОГИ
# (setgid — новые подпапки наследуют группу; на папках есть ACL, поэтому право группы ставим и через setfacl). Владельцы файлов не меняются.
docker compose run --rm --no-deps --user 0 --entrypoint sh backend -c \
  'chown -R 10001:10001 /app/storage; find /app/library_data/media /app/library_data/uploads -type d \( ! -group 10001 -o ! -perm -g=w \) -exec chgrp 10001 {} + -exec chmod g+rwxs {} +; find /app/library_data/media /app/library_data/uploads -type d -exec setfacl -m g::rwx,d:g::rwx {} +' || true
# --remove-orphans: убирает контейнер прежнего бэкенда библиотеки (сервис library удалён 06.12.2026)
docker compose up -d --remove-orphans
for i in $(seq 1 40); do
  curl -fs http://127.0.0.1:8000/api/health >/dev/null && break
  sleep 1
done
curl -fs http://127.0.0.1:8000/api/health >/dev/null || { echo "Бэкенд не отвечает, фронтенд не обновлён"; exit 1; }

echo "==> Выкладка фронтенда"
# --omit-dir-times: era не всегда владелец каталогов в $WEB_ROOT (напр. создан
# ранее от root), а utime() на чужой каталог не даёт даже при праве записи —
# rsync иначе падает на "failed to set times", и из-за set -e весь деплой срывается.
rsync -a --omit-dir-times --delete "$ROOT/frontend/dist/" "$WEB_ROOT/"
# конфиг nginx ustaz смонтирован файлом: после git reset у него новый inode — перечитываем
docker compose restart library-web >/dev/null
echo "Готово: https://daralearn.kz, https://ustaz.daralearn.kz и лендинги ielts/sat/labs.daralearn.kz"
