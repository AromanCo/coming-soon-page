# Sourced by the backup scripts: reads the settings and finds the database.
# The settings file is administrator-controlled (root:root 0600) and may define
# only the documented AROMAN_* values.

config_file=${AROMAN_BACKUP_CONFIG:-/etc/aroman/backup.env}
[[ -r "$config_file" ]] || {
  echo "Backup configuration is not readable: $config_file" >&2
  exit 1
}
# shellcheck disable=SC1090
source "$config_file"

: "${AROMAN_DB_PROJECT:?Set AROMAN_DB_PROJECT to the Compose project that owns the database}"
: "${AROMAN_BACKUP_DIR:?Set AROMAN_BACKUP_DIR}"
: "${AROMAN_BACKUP_PASSPHRASE_FILE:?Set AROMAN_BACKUP_PASSPHRASE_FILE}"
: "${AROMAN_BACKUP_RETENTION_DAYS:=28}"
: "${AROMAN_BACKUP_REMOTE:=}"

[[ "$AROMAN_BACKUP_RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]] || {
  echo "AROMAN_BACKUP_RETENTION_DAYS must be a positive integer" >&2
  exit 1
}
[[ -s "$AROMAN_BACKUP_PASSPHRASE_FILE" ]] || {
  echo "Backup encryption passphrase file is missing or empty" >&2
  exit 1
}

# The container is found by its labels, so a backup needs neither the Compose
# files nor the build settings of the release that happens to be checked out.
db_container=$(docker ps --quiet \
  --filter "label=com.docker.compose.project=$AROMAN_DB_PROJECT" \
  --filter "label=com.docker.compose.service=db" \
  --filter "label=com.docker.compose.oneoff=False")
[[ "$db_container" =~ ^[0-9a-f]+$ ]] || {
  echo "Expected exactly one running database in project $AROMAN_DB_PROJECT" >&2
  exit 1
}

# in_db COMMAND [ARGUMENT...]: runs a shell command inside the database container.
in_db() {
  docker exec -i "$db_container" sh -ec "$1" sh "${@:2}"
}

decrypt_backup() {
  gpg --batch --quiet --decrypt --pinentry-mode loopback \
    --passphrase-file "$AROMAN_BACKUP_PASSPHRASE_FILE" "$1"
}

latest_backup() {
  find "$AROMAN_BACKUP_DIR" -maxdepth 1 -type f -name 'aroman-postgres-*.dump.gpg' \
    | sort | tail -n 1
}
