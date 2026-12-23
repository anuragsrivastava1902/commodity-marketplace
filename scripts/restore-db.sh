#!/usr/bin/env bash
# Puts a backup file into an EMPTY database.
#
#   TARGET_DATABASE_URL="postgresql://..." ./scripts/restore-db.sh path/to/backup.dump
#
# It refuses to run if the target database already has tables (so it can never overwrite
# live data by accident). To restore into the live database, first make a NEW empty
# database, restore there, check it, and then point the app to it.
set -euo pipefail

cd "$(dirname "$0")"
# shellcheck source=pg-tools.sh
. ./pg-tools.sh

FILE="${1:-}"
URL="${TARGET_DATABASE_URL:-}"
[ -f "$FILE" ] || { echo "Give the backup file: ./scripts/restore-db.sh path/to/backup.dump" >&2; exit 1; }
[ -n "$URL" ] || { echo "Set TARGET_DATABASE_URL to the EMPTY database to restore into." >&2; exit 1; }
case "$URL" in postgres://* | postgresql://*) ;; *) echo "TARGET_DATABASE_URL must start with postgresql://" >&2; exit 1 ;; esac

echo "Backup file : $FILE"
echo "Restore into: $(host_of "$URL")"
choose_tools "$URL"

TABLES=$(psql "$URL" -tAc "select count(*) from information_schema.tables where table_schema = 'public'")
if [ "$TABLES" != "0" ]; then
  echo "Stop: the target database already has $TABLES tables. Use a new, empty database." >&2
  exit 1
fi

if [ "${CONFIRM:-}" != "yes" ]; then
  printf 'Type yes to restore into %s: ' "$(host_of "$URL")"
  read -r ANSWER
  [ "$ANSWER" = "yes" ] || { echo "Cancelled."; exit 1; }
fi

# The backup contains its own "public" schema, so an empty target must not have one.
# DROP SCHEMA without CASCADE fails if anything is still inside, so this cannot delete data.
psql "$URL" -qc "drop schema public" 2>/dev/null || true

if [ "$USE_DOCKER" = 1 ]; then
  docker run --rm -i -e PGURL="$URL" "$PG_IMAGE" sh -c 'pg_restore --no-owner --no-privileges --exit-on-error -d "$PGURL"' < "$FILE"
else
  pg_restore --no-owner --no-privileges --exit-on-error -d "$URL" "$FILE"
fi

echo "Restored. Tables: $(psql "$URL" -tAc "select count(*) from information_schema.tables where table_schema = 'public'")"
