#!/usr/bin/env bash
# Updates aroman.ir to the newest `main`. Run as root on AFRA.
# The old site stays up during the build, and step 3 saves the database first.
set -Eeuo pipefail
umask 022

cd "$(dirname "${BASH_SOURCE[0]}")/.."
env_file=${AFRA_ENV_FILE:-/etc/aroman/afra/website.env}
export AFRA_WEB_PORT=${AFRA_WEB_PORT:-3027}

stop() { echo "STOPPED: $1" >&2; exit 1; }
dc() { docker compose --project-name aroman-afra --env-file "$env_file" -f compose.afra.yaml "$@"; }
files() { curl -fsS "$1" | grep -o '/_next/static/[^"\\]*' | sort -u | md5sum; }
use_revision() { AROMAN_BUILD_REVISION=$(git rev-parse HEAD); export AROMAN_BUILD_REVISION; }

# main() keeps bash from reading this file again after git has replaced it.
main() {
  use_revision
  [ -z "$(git status --porcelain)" ] || stop "some files were changed in this folder"
  [ -n "$(dc ps -q web)" ] || stop "the site is not running as aroman-afra"

  echo "== 1/6 get the code"
  git fetch origin main
  git switch --detach FETCH_HEAD
  use_revision

  echo "== 2/6 build (the old site stays up)"
  dc build web

  echo "== 3/6 database backup"
  scripts/backup-postgres.sh || stop "no backup was made (first time: run scripts/install-backups.sh)"

  echo "== 4/6 switch to the new site"
  dc stop web
  dc rm -f migrate
  dc up -d --wait --wait-timeout 180 --pull never --no-build

  echo "== 5/6 check"
  curl -fsS https://aroman.ir/api/health || stop "aroman.ir does not answer"
  [ "$(files "http://127.0.0.1:$AFRA_WEB_PORT/")" = "$(files https://aroman.ir/)" ] \
    || stop "aroman.ir does not show the new site"

  echo
  echo "== 6/6 remove the old site images"
  docker images aroman-coming-soon --format '{{.Repository}}:{{.Tag}}' \
    | { grep -v ":$AROMAN_BUILD_REVISION$" || true; } | xargs -r docker rmi
  dc ps
  echo "DONE $AROMAN_BUILD_REVISION"
}

main
exit
