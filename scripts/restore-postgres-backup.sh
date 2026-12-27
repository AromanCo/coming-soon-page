#!/usr/bin/env bash
# Puts a backup into an empty database. It never writes over existing data.
set -Eeuo pipefail
umask 077

if (( $# != 2 )); then
  cat >&2 <<USAGE
Usage: $0 BACKUP.dump.gpg aroman_restore_TARGET   into an empty side database
       $0 BACKUP.dump.gpg --new-server            into the site database of a new, empty server
USAGE
  exit 2
fi

backup_path=$1
target=$2

# shellcheck source=scripts/backup-common.sh
source "$(dirname "${BASH_SOURCE[0]}")/backup-common.sh"

[[ -r "$backup_path" ]] || { echo "Backup is not readable" >&2; exit 1; }

# On a new server the tables must belong to the migration role, as they did before.
# shellcheck disable=SC2016
if [[ "$target" == "--new-server" ]]; then
  target_database=$(in_db 'printf %s "$POSTGRES_DB"' </dev/null)
  login='user=$POSTGRES_MIGRATION_USER; export PGPASSWORD="$(cat /run/secrets/db_migration_password)"'
elif [[ "$target" =~ ^aroman_restore_[a-zA-Z0-9_]+$ ]]; then
  target_database=$target
  login='user=$POSTGRES_USER; export PGPASSWORD="$(cat /run/secrets/db_admin_password)"'
else
  echo "Refusing restore: target must begin with aroman_restore_ or be --new-server" >&2
  exit 1
fi

# shellcheck disable=SC2016
table_count=$(in_db "$login"'
  psql -X --username "$user" --dbname "$1" --tuples-only --no-align \
    --command "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('\''pg_catalog'\'', '\''information_schema'\'') AND c.relkind IN ('\''r'\'', '\''p'\'')"
' "$target_database" </dev/null)

if [[ "$table_count" != "0" ]]; then
  echo "Refusing restore: target database is not empty" >&2
  exit 1
fi

# shellcheck disable=SC2016
decrypt_backup "$backup_path" | in_db "$login"'
  exec pg_restore --username "$user" --dbname "$1" \
    --no-owner --no-privileges --exit-on-error --single-transaction
' "$target_database"

echo "Restore completed into: $target_database"
