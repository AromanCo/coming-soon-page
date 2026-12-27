# AFRA website deployment

Run the AFRA commands as root on Ubuntu 24.04 amd64 with the existing Nginx
vhosts for `aroman.ir` and `www.aroman.ir`. Use Docker Engine and CLI 28.0
or newer (API 1.48 or newer) on the builder and AFRA, and Docker Compose
v5.8.1. Check with `docker version` and `docker compose version`.
Platform-specific archive export needs API 1.48. Engines before 28.0 can
expose localhost-published ports to other hosts on the same layer-2 segment.
[Docker Engine API matrix](https://docs.docker.com/reference/api/engine/#api-version-matrix),
[Docker image save](https://docs.docker.com/reference/cli/docker/image/save/),
[Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

The Git checkout is `/root/dev/aroman/coming-soon-page`. The Compose project
is `aroman-afra`. It owns one PostgreSQL volume and three services, with
Next.js listening on host loopback port 3027 and PostgreSQL on an internal
Docker network. Caddy and bot workers are outside this project. The existing
Sweden deployment and Telegram tunnel are outside this procedure. The
site keeps real phone numbers, so turn on [the backups](#backups) with it.

## Check out the approved release on AFRA

Fetch the reviewed commit into the permanent Git checkout. For an offline
release, first verify and stage the artifacts in the
[offline fallback](#offline-image-transfer-fallback).

```bash
set -euo pipefail
read -r -p 'Approved full release Git SHA: ' revision
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
cd /root/dev/aroman/coming-soon-page
test -z "$(git status --porcelain)"
git fetch "${AFRA_SOURCE_BUNDLE:-origin}" refs/heads/main
unset AFRA_SOURCE_BUNDLE
git merge-base --is-ancestor "$revision" FETCH_HEAD
release_branch="afra-release-$revision"
if ! git show-ref --verify --quiet "refs/heads/$release_branch"; then
  git branch "$release_branch" "$revision"
fi
test "$(git rev-parse "$release_branch")" = "$revision"
git switch "$release_branch"
test "$(git rev-parse HEAD)" = "$revision"

# The non-root PostgreSQL and migration users read these bind-mounted files.
chmod 0755 db/migrations db/production db/production/create-roles.sh
chmod 0644 db/migrations/*.sql db/production/create-roles.sql db/production/grant-runtime-privileges.sql
```

These permissions let the containers read the mounted database source files
even when Git inherits a restrictive umask.

## Initialize AFRA configuration once

Create a new root-only directory. The script block refuses to overwrite an
existing AFRA directory with credentials. Docker must be rootful without UID
remapping for the numeric ownership below. Compose binds file-backed secrets
with their host ownership. PostgreSQL's Alpine image uses UID/GID 70 and the
web image uses UID/GID 1000.

Run the following only for the first installation. The parent stays
`root:root` and mode `0700` so host users with matching UIDs or GIDs
cannot traverse it. The web container receives only the runtime database
password and waitlist HMAC secret. PostgreSQL reads the database secrets
during initialization and the migration container receives only its own
password.

```bash
umask 077
[[ -d /etc/aroman ]] || install -d -o root -g root -m 0700 /etc/aroman
mkdir -m 0700 /etc/aroman/afra
secrets=/etc/aroman/afra/secrets
install -d -o root -g root -m 0700 "$secrets"
install -o root -g root -m 0600 .env.afra.example /etc/aroman/afra/website.env

for name in db_admin_password db_migration_password db_app_password waitlist_hash_secret; do
  openssl rand -hex 32 > "$secrets/$name"
done
chown 0:70 "$secrets/db_admin_password" "$secrets/db_migration_password"
chown 1000:70 "$secrets/db_app_password"
chmod 0440 "$secrets/db_admin_password" "$secrets/db_migration_password" "$secrets/db_app_password"
chown 1000:1000 "$secrets/waitlist_hash_secret"
chmod 0400 "$secrets/waitlist_hash_secret"
```

Keep these files for the lifetime of the
database volume. Replacing password files alone does not rotate existing
PostgreSQL roles. Keep credentials, raw resolved configuration and diagnostic
logs with request or SQL payloads out of release artifacts.

## Verify the Nginx trust boundary

Use [the AFRA Nginx example](../deploy/nginx/aroman-afra.conf.example) to review
the existing HTTPS site configuration. Keep existing TLS listeners,
certificates, redirects and compatible security headers. Merge equivalent
headers and CSP into the effective configuration once. Check any nested
`add_header` and `proxy_set_header` directives because they affect inheritance.
On both domains, every location that proxies to Next.js must receive the
canonical overwrite and discard inbound `Forwarded`. Keep real IP rewriting
disabled for direct traffic. If Nginx is behind another proxy, limit real IP
rewriting to explicitly trusted proxy addresses. A public client must never
be able to set `$remote_addr` through a request header. Keep the app origin on
loopback and keep unrelated containers off its Docker networks. Local
processes that can reach the origin are inside this trust boundary.
[Nginx proxy module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header),
[Nginx headers module](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header)

Use the default NAT bridge gateway mode and keep Docker direct routing disabled
for this stack. A daemon with `allow-direct-routing`, trusted bridge
interfaces, or routed gateway mode can make a container port reachable by
its container IP despite a loopback host mapping. Verify from a separate
network peer that TCP 3027 on AFRA's non-loopback addresses and TCP 3000 on
the web container address are unreachable. Verify from AFRA that Nginx can
reach `127.0.0.1:3027`.
[Docker direct routing and gateway modes](https://docs.docker.com/engine/network/port-publishing/#direct-routing)

The `/mini/` location is the Mini App. It repeats every security header, because
a nested `add_header` drops the inherited ones, but lets Telegram's web client
frame the page. Put it in every HTTPS server that proxies the website, before `location /`, and never widen the policy of the
rest of the site for it.

Retain the existing waitlist HTTP 503 gate, including normalized and
trailing-slash paths. The example uses a regex location for those paths.
Verify it takes precedence over any generic proxy location. The existing
canonical header overwrite and upstream already match the AFRA app based on
the supplied host baseline. Apply any required Nginx changes through the
existing vhost configuration, then run `nginx -t && systemctl reload nginx`.
Keep the site definitions and TLS material in place.

## Pull PostgreSQL and build the web image on AFRA

Use the approved checkout and review the public URL, privacy address and
social links in `/etc/aroman/afra/website.env`. Next.js embeds these settings
during the build. Pull the pinned PostgreSQL manifest explicitly so Compose
can keep automatic pulls disabled at startup.

```bash
set -euo pipefail
cd /root/dev/aroman/coming-soon-page
export AROMAN_BUILD_REVISION="$(git rev-parse --verify HEAD)"
compose=(docker compose --project-name aroman-afra --env-file /etc/aroman/afra/website.env -f compose.afra.yaml)
"${compose[@]}" config --quiet
pg_image=$("${compose[@]}" config --images db)
docker image pull --platform linux/amd64 "$pg_image"
"${compose[@]}" build web
```

Both database services select the Docker Official Image's Linux amd64
PostgreSQL 16.16 registry manifest for Alpine 3.25. Docker verifies the
pinned digest on pull. Local image IDs can differ between image stores, so
verify the PostgreSQL image by its exact digest-qualified reference.
[PostgreSQL 16.16 release notes](https://www.postgresql.org/docs/release/16.16/),
[Docker Official Image source](https://github.com/docker-library/postgres/blob/5f4fd2610c1a678ef1bc7ec2962e39f32d895387/16/alpine3.25/Dockerfile),
[Docker containerd image store](https://docs.docker.com/engine/storage/containerd/)

## Start and verify the site

Use this block after the direct build or offline import for each authorized
release. The commands use the checked-out Git SHA and a fixed loopback port.
Leave the previous site's project and volumes alone. Confirm port 3027 is
available on first install. For updates, `stop web` and `rm -f migrate`
ensure the web stays down until the migration for the selected checkout
succeeds.

```bash
set -euo pipefail
cd /root/dev/aroman/coming-soon-page
export AROMAN_BUILD_REVISION="$(git rev-parse --verify HEAD)" AFRA_WEB_PORT=3027
compose=(docker compose --project-name aroman-afra --env-file /etc/aroman/afra/website.env -f compose.afra.yaml)
"${compose[@]}" config --quiet
test "$("${compose[@]}" config --services | sort | paste -sd ' ' -)" = "db migrate web"
pg_image=$("${compose[@]}" config --images db)
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$pg_image")" = linux/amd64
web_image="aroman-coming-soon:$AROMAN_BUILD_REVISION"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.Os}}/{{.Architecture}}' "$web_image")" = "$AROMAN_BUILD_REVISION linux/amd64"
"${compose[@]}" stop web
"${compose[@]}" rm -f migrate
"${compose[@]}" up -d --wait --wait-timeout 180 --pull never --no-build
"${compose[@]}" ps --all
test "$(docker inspect --format '{{.State.ExitCode}}' "$("${compose[@]}" ps --all -q migrate)")" = 0
test "$(docker inspect --format '{{json (index .NetworkSettings.Ports "5432/tcp")}}' "$("${compose[@]}" ps -q db)")" = null
test "$("${compose[@]}" port web 3000)" = 127.0.0.1:3027
curl -fsS http://127.0.0.1:3027/api/health
for domain in aroman.ir www.aroman.ir; do
  curl -fsSL "https://$domain/api/health"
  test "$(curl -sS -L -o /dev/null -w '%{http_code}' "https://$domain/api/waitlist")" = 503
done
```

A successful health response is `{"status":"ok"}`. PostgreSQL initializes
the administrator, migration and application logins on the empty volume.
Migrations use the schema-owner login and grant the application execution
rights on the waitlist functions. The application cannot access the tables
directly. If initialization fails, inspect the cause inside the root session
before retrying. PostgreSQL's entrypoint only runs initialization scripts on
an empty data directory. A failed initialization can leave a partially
initialized volume. Repair the bootstrap before retrying or reset the new
volume only after explicitly confirming that it is the disposable AFRA volume.

## Update the site

After the first installation, this is the whole update. It takes the newest
`main`, builds while the old site stays up, makes an encrypted backup, switches,
checks `aroman.ir` and removes the old images:

```bash
bash /root/dev/aroman/coming-soon-page/scripts/afra-update.sh
```

It ends with `DONE` and the Git SHA. `STOPPED` before step 4 leaves the old site
untouched.

## Backups

Run this once as root, while the site is running. It creates
`/etc/aroman/backup.env` and a random passphrase if they do not exist, proves one
backup and one restore, and only then turns on the timers:

```bash
bash /root/dev/aroman/coming-soon-page/scripts/install-backups.sh
```

- **Every night at 02:20**, `aroman-backup.timer` writes an AES-256 encrypted dump to
  `/var/backups/aroman`, opens it again and checks that the numbers and the
  perfumes are in it. Files are removed after 28 days, only when a new backup
  has succeeded.
- **Every Sunday at 04:20**, `aroman-backup-verify.timer` restores the newest backup into a
  temporary database and compares its totals with the live one. It also fails
  when the newest backup is older than two days.

Both use the time zone of the server. Nothing sends a message when they fail, so look now and then:

```bash
systemctl list-timers 'aroman-backup*'; systemctl --failed; ls -lh /var/backups/aroman
```

**Keep a copy outside the server.** On your own computer, with GnuPG and rsync,
run this every week. The first run also fetches the passphrase. It says so when
the server has stopped making backups:

```bash
scripts/fetch-backups.sh root@SERVER
```

### Recover on a new server

Install as usual, with new credentials, but start only the database. Copy the
backup and the passphrase to the server, install `/etc/aroman/backup.env` from
the example, and restore before the site starts for the first time:

```bash
"${compose[@]}" up -d --wait --pull never db
scripts/restore-postgres-backup.sh /path/to/aroman-postgres-DATE.dump.gpg --new-server
"${compose[@]}" up -d --wait --wait-timeout 180 --pull never --no-build
```

The restore refuses a database that already has tables. The start afterwards
runs the migrations and gives the application its rights again.

## Waitlist activation is separate

After the owner approves accepting waitlist data, verify the canonical header
overwrite, body limits and operational data handling. Rehearse registration,
rate limiting and spoofed header handling on an isolated environment with
synthetic data. Then replace only the waitlist location's `return 503;` with
`proxy_pass http://127.0.0.1:3027;`. Keep the 4 KiB body limit, inherited proxy
and security directives, and access logging disabled for that location.
Run `nginx -t && systemctl reload nginx`. Confirm the public health endpoint
and send a POST with an empty JSON object. Expect HTTP 400 without creating a
subscription. Restore `return 503;` and reload Nginx to disable registrations.

```bash
test "$(curl -sS -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
  --data '{}' https://aroman.ir/api/waitlist)" = 400
```

## Offline image transfer fallback

If AFRA cannot pull or build directly, stage the reviewed tip of `main` on a
trusted, connected builder with the Docker containerd image store. Use the same
public settings as AFRA. The export tag keeps the PostgreSQL manifest under
its original repository name in the archive so AFRA's containerd image store
can resolve the pinned digest after loading.

```bash
set -euo pipefail
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain)"
export AROMAN_BUILD_REVISION="$(git rev-parse --verify HEAD)"
revision="$AROMAN_BUILD_REVISION"
compose=(docker compose --env-file .env.afra.example -f compose.afra.yaml)
"${compose[@]}" config --quiet
pg_image=$("${compose[@]}" config --images db)
pg_export_tag="${pg_image%@*}-afra-offline-${pg_image##*:}"
docker image pull --platform linux/amd64 "$pg_image"
docker image tag "$pg_image" "$pg_export_tag"
"${compose[@]}" build web
web_image="aroman-coming-soon:$revision"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.Os}}/{{.Architecture}}' "$web_image")" = "$revision linux/amd64"

umask 077
release_dir="$HOME/aroman-releases/$revision"
mkdir -p "$release_dir"
git bundle create "$release_dir/source.bundle" refs/heads/main
test "$(git bundle list-heads "$release_dir/source.bundle" refs/heads/main)" = "$revision refs/heads/main"
docker image save --platform linux/amd64 "$web_image" "$pg_export_tag" | gzip > "$release_dir/images.tar.gz"
(cd "$release_dir" && sha256sum source.bundle images.tar.gz > SHA256SUMS && sha256sum SHA256SUMS)
```

Transfer the three files through the approved authenticated delivery channel
to `/root/aroman-releases/<full SHA>/`. Obtain the approved Git SHA and the
printed SHA-256 of `SHA256SUMS` from the trusted builder over an authenticated
channel. On AFRA, verify the artifacts and load the images.

```bash
set -euo pipefail
read -r -p 'Approved full release Git SHA: ' revision
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
read -r -p 'Trusted SHA-256 of SHA256SUMS: ' expected_checksums_hash
[[ "$expected_checksums_hash" =~ ^[0-9a-f]{64}$ ]]
release_dir="/root/aroman-releases/$revision"
(
  cd "$release_dir"
  printf '%s  SHA256SUMS\n' "$expected_checksums_hash" | sha256sum --check
  sha256sum --check --strict SHA256SUMS
)
docker image load --input "$release_dir/images.tar.gz"
export AFRA_SOURCE_BUNDLE="$release_dir/source.bundle"
```

In the same shell, follow the checkout and startup steps using the same
approved SHA, skipping the direct pull and build. The startup checks require
the pinned PostgreSQL reference to resolve locally and the web image's
revision to match. If the image store lost the digest reference during
transfer, explicitly pull that exact reference or regenerate the archive on
a containerd-backed builder before starting.

## Rollback

For first-install rollback, take down only the AFRA website project using the
initialized `compose` command above. Keep its database volume, images, Git
checkout and secret files for diagnosis and retry.

```bash
"${compose[@]}" down
```

To return to a previous release of this stack, check out the previously
approved SHA and prepare its images directly or from its retained offline
artifacts. Then run the startup and verification block. Use a release that
supports the current database schema and pins an approved PostgreSQL image.
A pre-release pin to 16.14 is outside the rollback set. Rollback preserves the
volume and requires a schema-compatible release. If none is available, keep
the website stopped until a fix is ready.
The old host-managed stack is outside this rollback path.

## Retire the legacy host Compose overrides

After deployment and verification, these three exact paths from the previous
AFRA preflight are eligible for removal once the operator confirms they have
no remaining consumers. Keep them if any separate bot operation still uses
them.

- `/root/.config/aroman-inplace/compose.ecr.yaml`
- `/root/.config/aroman-inplace/compose.nginx.yaml`
- `/root/.config/server-maintenance/aroman-db-compat.override.yaml`
