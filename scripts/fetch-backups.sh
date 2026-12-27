#!/usr/bin/env bash
# Run on your own computer: copies the encrypted backups from the server, so
# they survive the server. Usage: scripts/fetch-backups.sh root@SERVER
set -Eeuo pipefail
umask 077

(( $# == 1 )) || { echo "Usage: $0 root@SERVER" >&2; exit 2; }
server=$1
copies=${AROMAN_LOCAL_BACKUPS:-$HOME/aroman-backups}
passphrase=${AROMAN_LOCAL_PASSPHRASE:-$HOME/.config/aroman/backup-passphrase}

mkdir -p "$copies" "$(dirname "$passphrase")"
rsync --archive --include='aroman-postgres-*.dump.gpg' --exclude='*' \
  "$server:/var/backups/aroman/" "$copies/"
if [[ ! -s "$passphrase" ]]; then
  ssh "$server" cat /etc/aroman/backup-passphrase >"$passphrase"
fi

newest=$(find "$copies" -maxdepth 1 -name 'aroman-postgres-*.dump.gpg' | sort | tail -n 1)
[[ -n "$newest" ]] || { echo "The server has no backups" >&2; exit 1; }
gpg --batch --quiet --decrypt --pinentry-mode loopback \
  --passphrase-file "$passphrase" --output /dev/null "$newest"

if [[ -z $(find "$newest" -mtime -2) ]]; then
  echo "WARNING: the server has made no backup for two days. Newest: $(basename "$newest")" >&2
  exit 1
fi
# Old copies go only while new ones keep coming.
find "$copies" -maxdepth 1 -name 'aroman-postgres-*.dump.gpg' -mtime +28 -delete
echo "OK: $(find "$copies" -name '*.dump.gpg' | wc -l) backups in $copies, newest $(basename "$newest")"
