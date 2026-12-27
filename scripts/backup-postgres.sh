#!/usr/bin/env bash
# Makes one encrypted backup of the database and removes the expired ones.
set -Eeuo pipefail
umask 077

# shellcheck source=scripts/backup-common.sh
source "$(dirname "${BASH_SOURCE[0]}")/backup-common.sh"

mkdir -p "$AROMAN_BACKUP_DIR"
chmod 0700 "$AROMAN_BACKUP_DIR"
exec 9>"$AROMAN_BACKUP_DIR/.backup.lock"
flock -n 9 || {
  echo "Another AROMAN backup is already running" >&2
  exit 1
}

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
final_path="$AROMAN_BACKUP_DIR/aroman-postgres-$timestamp.dump.gpg"
partial_path="$final_path.partial"

on_exit() {
  status=$?
  rm -f -- "$partial_path"
  if (( status == 0 )); then
    logger -t aroman-backup "PostgreSQL backup completed successfully"
  else
    logger -t aroman-backup "PostgreSQL backup failed with status $status"
  fi
}
trap on_exit EXIT

# shellcheck disable=SC2016
in_db '
  export PGPASSWORD="$(cat /run/secrets/db_migration_password)"
  exec pg_dump \
    --username "$POSTGRES_MIGRATION_USER" \
    --dbname "$POSTGRES_DB" \
    --format=custom \
    --compress=6 \
    --no-owner \
    --no-privileges
' </dev/null | gpg \
    --batch \
    --yes \
    --symmetric \
    --cipher-algo AES256 \
    --pinentry-mode loopback \
    --passphrase-file "$AROMAN_BACKUP_PASSPHRASE_FILE" \
    --output "$partial_path"

# Decrypt all of it again, and make sure that the people and their perfumes are in it.
contents=$(decrypt_backup "$partial_path" | in_db 'pg_restore --list && cat >/dev/null')
for table in waitlist_subscriptions coming_soon_perfumes; do
  [[ "$contents" == *"TABLE DATA public $table "* ]] || {
    echo "The backup does not contain $table" >&2
    exit 1
  }
done

mv -- "$partial_path" "$final_path"

if [[ -n "$AROMAN_BACKUP_REMOTE" ]]; then
  command -v rclone >/dev/null || {
    echo "AROMAN_BACKUP_REMOTE is set but rclone is not installed" >&2
    exit 1
  }
  rclone copyto "$final_path" "${AROMAN_BACKUP_REMOTE%/}/$(basename "$final_path")"
fi

# Only a run that made a new backup gets here, so failures never use up the old ones.
find "$AROMAN_BACKUP_DIR" \
  -maxdepth 1 \
  -type f \
  -name 'aroman-postgres-*.dump.gpg' \
  -mtime "+$AROMAN_BACKUP_RETENTION_DAYS" \
  -delete

echo "Backup saved: $final_path ($(du -h "$final_path" | cut -f1))"
