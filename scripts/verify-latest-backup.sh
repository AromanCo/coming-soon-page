#!/usr/bin/env bash
# Restores the newest backup into a temporary database and compares it with the
# live one. Prints totals only, never a phone number or a name.
set -Eeuo pipefail
umask 077

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=scripts/backup-common.sh
source "$script_dir/backup-common.sh"

target_database="aroman_restore_verify_$(date -u +%Y%m%d%H%M%S)_$$"
created=0

cleanup() {
  status=$?
  if (( created == 1 )); then
    # shellcheck disable=SC2016
    in_db '
      export PGPASSWORD="$(cat /run/secrets/db_admin_password)"
      dropdb --username "$POSTGRES_USER" --if-exists --force "$1"
    ' "$target_database" </dev/null >/dev/null || true
  fi
  if (( status == 0 )); then
    logger -t aroman-backup-verify "Encrypted PostgreSQL restore verification succeeded"
  else
    logger -t aroman-backup-verify "Encrypted PostgreSQL restore verification failed with status $status"
  fi
}
trap cleanup EXIT

backup_path=$(latest_backup)
[[ -n "$backup_path" ]] || { echo "No encrypted backup found" >&2; exit 1; }

stamp=$(basename "$backup_path")
stamp=${stamp#aroman-postgres-}
stamp=${stamp%.dump.gpg}
taken_at=$(date -u -d "${stamp:0:8} ${stamp:9:2}:${stamp:11:2}:${stamp:13:2}" '+%Y-%m-%d %H:%M:%S+00')

# Backups are daily, so an older one means that they have been failing.
if (( $(date -u +%s) - $(date -u -d "$taken_at" +%s) > 2 * 86400 )); then
  echo "The newest backup is more than two days old: $taken_at" >&2
  exit 1
fi

# shellcheck disable=SC2016
in_db '
  export PGPASSWORD="$(cat /run/secrets/db_admin_password)"
  createdb --username "$POSTGRES_USER" --template template0 "$1"
' "$target_database" </dev/null
created=1

"$script_dir/restore-postgres-backup.sh" "$backup_path" "$target_database" >/dev/null

# count_rows DATABASE: numbers and perfumes that existed when the backup was taken.
count_rows() {
  # shellcheck disable=SC2016
  in_db '
    export PGPASSWORD="$(cat /run/secrets/db_admin_password)"
    psql -X --username "$POSTGRES_USER" --dbname "${1:-$POSTGRES_DB}" --tuples-only --no-align \
      --field-separator " " --set ON_ERROR_STOP=1 --set taken_at="$2" <<SQL
SELECT (SELECT count(*) FROM waitlist_subscriptions WHERE created_at < :'\''taken_at'\''),
       (SELECT count(*) FROM coming_soon_perfumes WHERE created_at < :'\''taken_at'\'');
SQL
  ' "$1" "$taken_at" </dev/null
}

live=$(count_rows "")
saved=$(count_rows "$target_database")
read -r live_numbers live_perfumes <<<"$live"
read -r saved_numbers saved_perfumes <<<"$saved"

# The live side may have fewer rows, because people can ask to be deleted.
if (( saved_numbers < live_numbers || saved_perfumes < live_perfumes )); then
  echo "Restore verification failed: $saved_numbers of $live_numbers numbers and $saved_perfumes of $live_perfumes perfumes came back" >&2
  exit 1
fi

echo "Restore verification succeeded for the backup of $taken_at: $saved_numbers numbers, $saved_perfumes perfumes."
