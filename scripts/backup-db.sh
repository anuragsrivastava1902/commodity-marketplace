#!/usr/bin/env bash
# Makes a backup file of a database.
#
#   BACKUP_DATABASE_URL="postgresql://..." ./scripts/backup-db.sh
#
# Use the DIRECT address of the database (not the pooled one, the host without "-pooler").
# The backup goes to ~/commodity-backups (or BACKUP_DIR), outside the repository, and is
# readable only by you. It holds personal data (names, phone numbers): never put it in Git.
# The script only READS the database. It deletes nothing, also no old backups.
set -euo pipefail

cd "$(dirname "$0")"
# shellcheck source=pg-tools.sh
. ./pg-tools.sh

URL="${BACKUP_DATABASE_URL:-}"
if [ -z "$URL" ]; then
  echo "Set BACKUP_DATABASE_URL to the direct address of the database first." >&2
  exit 1
fi
case "$URL" in postgres://* | postgresql://*) ;; *) echo "BACKUP_DATABASE_URL must start with postgresql://" >&2; exit 1 ;; esac

DIR="${BACKUP_DIR:-$HOME/commodity-backups}"
umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"

HOST=$(host_of "$URL")
echo "Backing up the database on: $HOST"
choose_tools "$URL"

STAMP=$(date +%Y-%m-%d_%H%M)
FILE="$DIR/backup_${STAMP}.dump"
PART="$FILE.part"
trap 'rm -f "$PART"' EXIT

# -Fc: compact archive that pg_restore reads.
# --no-owner, --no-privileges: so it can be restored into any database, any user name.
# -n public: our tables only (not the extra schemas a cloud company may add).
if [ "$USE_DOCKER" = 1 ]; then
  docker run --rm -e PGURL="$URL" "$PG_IMAGE" sh -c 'pg_dump "$PGURL" -Fc --no-owner --no-privileges -n public' > "$PART"
else
  pg_dump "$URL" -Fc --no-owner --no-privileges -n public > "$PART"
fi

# Check the file can be read, and holds our main tables.
if [ "$USE_DOCKER" = 1 ]; then
  LIST=$(docker run --rm -i "$PG_IMAGE" pg_restore --list < "$PART")
else
  LIST=$(pg_restore --list "$PART")
fi
for table in users locations commodities listings; do
  echo "$LIST" | grep -q "TABLE public $table " || { echo "The backup has no table '$table'. Not saved." >&2; exit 1; }
done

mv "$PART" "$FILE"
trap - EXIT
echo "Done: $FILE ($(du -h "$FILE" | cut -f1))"
echo "Backups in $DIR: $(ls -1 "$DIR"/backup_*.dump | wc -l)"
echo "Reminder: copy this file to your second safe place (see docs/deployment/backup-and-recovery.md)."
