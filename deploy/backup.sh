#!/usr/bin/env bash
# Согласованный комплект: база, файлы учебных материалов и библиотека. Хранится 14 дней.
# Запуск по расписанию (от root): 15 3 * * * /home/era/daralearn/deploy/backup.sh
set -euo pipefail
DIR=${BACKUP_DIR:-/root/backups}
mkdir -p "$DIR"
chmod 700 "$DIR"
exec 9>"$DIR/.daralearn-backup.lock"
flock -n 9 || exit 0
OUT="$DIR/daralearn-$(date -u +%Y%m%dT%H%M%SZ)"
STAGE="$OUT.incomplete"
mkdir "$STAGE"
# A deployment recreates the backend container. Read its persistent mounts through
# an independent read-only helper so an unrelated rollout cannot kill tar mid-stream.
SNAPSHOT_CONTAINER="$(docker run -d --rm --read-only --network none --memory 128m \
  --volumes-from daralearn-backend-1:ro python:3.12-slim sleep infinity)"
trap 'docker rm -f "$SNAPSHOT_CONTAINER" >/dev/null 2>&1 || true' EXIT
docker inspect --format '{{.Image}}' daralearn-backend-1 > "$STAGE/backend-image.txt"
BACKUP_REPO="$(cd "$(dirname "$0")/.." && pwd)"
git -c "safe.directory=$BACKUP_REPO" -C "$BACKUP_REPO" rev-parse HEAD > "$STAGE/checkout.txt"
# Database first: immutable content objects created during the backup can be extra,
# but a committed database reference must not point to an object absent from the archive.
docker exec daralearn-db-1 pg_dump -U daralearn -Fc daralearn > "$STAGE/database.dump"
docker exec "$SNAPSHOT_CONTAINER" tar -C /app/storage -czf - . > "$STAGE/storage.tar.gz"
docker exec "$SNAPSHOT_CONTAINER" tar -C /app/library_data -czf - . > "$STAGE/library.tar.gz"
(cd "$STAGE" && sha256sum database.dump storage.tar.gz library.tar.gz backend-image.txt checkout.txt > SHA256SUMS)
mv "$STAGE" "$OUT"
# Only remove complete sets produced by this script; failed/incomplete backups stay for inspection.
find "$DIR" -maxdepth 2 -type f -name SHA256SUMS -mtime +14 -print0 |
  while IFS= read -r -d '' manifest; do
    old="$(dirname "$manifest")"
    case "$(basename "$old")" in daralearn-[0-9]*Z) rm -rf -- "$old" ;; esac
  done
echo "backup ok: $OUT"
