#!/usr/bin/env bash
# Turns on the daily encrypted backup and its weekly restore test on AFRA.
# Run as root. Running it again changes no setting, passphrase or backup.
set -Eeuo pipefail
umask 077

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
units_dir=/etc/systemd/system
config_file=/etc/aroman/backup.env
units=(aroman-backup.service aroman-backup.timer aroman-backup-verify.service aroman-backup-verify.timer)

(( EUID == 0 )) || { echo "Run this as root" >&2; exit 1; }
for tool in docker gpg flock openssl systemctl logger; do
  command -v "$tool" >/dev/null || { echo "Missing program: $tool" >&2; exit 1; }
done

if [[ ! -e "$config_file" ]]; then
  install -d -o root -g root -m 0700 "$(dirname "$config_file")"
  install -o root -g root -m 0600 "$script_dir/../deploy/backup/backup.env.example" "$config_file"
fi
# shellcheck disable=SC1090
source "$config_file"

install -d -o root -g root -m 0700 "$AROMAN_BACKUP_DIR"
if [[ ! -s "$AROMAN_BACKUP_PASSPHRASE_FILE" ]]; then
  # A new passphrase cannot open the backups that an earlier one made.
  if compgen -G "$AROMAN_BACKUP_DIR/aroman-postgres-*.dump.gpg" >/dev/null; then
    echo "There are backups, but their passphrase is missing: $AROMAN_BACKUP_PASSPHRASE_FILE" >&2
    exit 1
  fi
  openssl rand -hex 32 >"$AROMAN_BACKUP_PASSPHRASE_FILE"
fi

# Prove one backup and one restore before anything is scheduled.
"$script_dir/backup-postgres.sh"
"$script_dir/verify-latest-backup.sh"

for unit in "${units[@]}"; do
  sed "s|/root/dev/aroman/coming-soon-page/scripts/|$script_dir/|" \
    "$script_dir/../deploy/systemd/$unit" >"$units_dir/$unit"
  chmod 0644 "$units_dir/$unit"
done
systemctl daemon-reload
systemctl enable --now aroman-backup.timer aroman-backup-verify.timer
# Once more through systemd, the way it will run every night.
systemctl start aroman-backup.service
systemctl list-timers --no-pager 'aroman-backup*'

echo
echo "BACKUPS ARE ON. Now run scripts/fetch-backups.sh on your own computer:"
echo "a backup that exists only on this server is lost together with it."
