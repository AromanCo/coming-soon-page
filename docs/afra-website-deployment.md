# AFRA website deployment

Run the AFRA commands as root on Ubuntu 24.04 amd64, using Docker Compose
v5.8.1 and the existing Nginx vhosts for `aroman.ir` and `www.aroman.ir`.
The Git checkout is `/root/dev/aroman/coming-soon-page`. The Compose project
is `aroman-afra`. It owns one PostgreSQL volume and three services, with
Next.js listening on host loopback port 3027 and PostgreSQL on an internal
Docker network. Caddy and bot workers are outside this project. The existing
Sweden deployment and Telegram tunnel are outside this procedure. Automated
backups are intentionally deferred because this installation currently contains
no critical production data. Reassess backup and restore before accepting real
waitlist data.

## Build and stage the release

On a connected, trusted build machine, use a clean checkout of the reviewed
commit at the tip of `main`. Review the example's public URL, privacy address
and any approved social links before building. Use the same public settings on
AFRA. Next.js embeds these settings during the build.

```bash
set -euo pipefail
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain)"
export AROMAN_BUILD_REVISION="$(git rev-parse --verify HEAD)"
revision="$AROMAN_BUILD_REVISION"

# Official PostgreSQL amd64 manifest and the immutable local image ID it declares.
pg_source=postgres:16.14-alpine@sha256:7a396fd264a2067788b6551122b50f162bf6136312c7fc9d74381cb92c648382
pg_id=sha256:de3a4eab8fdfa507ea92aac488b916b08089e515db49b055fe71dfa271ba3a28
docker pull --platform linux/amd64 "$pg_source"
test "$(docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}}' "$pg_source")" = "$pg_id linux/amd64"

compose=(docker compose --env-file .env.afra.example -f compose.afra.yaml)
"${compose[@]}" config --quiet
"${compose[@]}" build web
web_image="aroman-coming-soon:$revision"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$web_image")" = "$revision"

umask 077
mkdir -p "$HOME/aroman-releases/$revision"
release_dir="$HOME/aroman-releases/$revision"
git bundle create "$release_dir/source.bundle" refs/heads/main
docker image save --platform linux/amd64 "$web_image" "$pg_source" | gzip > "$release_dir/images.tar.gz"
docker image inspect --format '{{.Id}}' "$web_image" > "$release_dir/web-image-id"
(cd "$release_dir" && sha256sum source.bundle images.tar.gz web-image-id > SHA256SUMS)
```

This uses the repository's existing offline Docker archive and checksum delivery
pattern, with a Git bundle for the matching source. The PostgreSQL source digest
is the official 16.14 amd64 manifest. The local image ID pins the image config
and root filesystem identities and works after `docker load` even if the
registry digest reference is absent. Both database services use that exact ID.
Review PostgreSQL minor updates separately before production data is collected.
[PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/)

Transfer all four files through the approved authenticated delivery channel to
`/root/aroman-releases/<full SHA>/`. Obtain the expected full Git SHA and archive
checksums from the trusted builder. Keep the last known-good release directory
and image available for rollback. The directory stores delivery artifacts only.
Compose always runs from the permanent Git checkout.

## Initialize AFRA configuration once

Create a new root-only directory. The script block refuses to overwrite an
existing AFRA directory with credentials. Docker must be rootful without UID
remapping for the numeric ownership below. Compose binds file-backed secrets
with their host ownership. PostgreSQL's Alpine image uses UID/GID 70 and the
web image uses UID/GID 1000.

First import and check out the approved release on AFRA.

```bash
set -euo pipefail
read -r -p 'Approved full release Git SHA: ' revision
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
release_dir="/root/aroman-releases/$revision"
(cd "$release_dir" && sha256sum --check SHA256SUMS)

cd /root/dev/aroman/coming-soon-page
test -z "$(git status --porcelain)"
git fetch "$release_dir/source.bundle" refs/heads/main
test "$(git rev-parse FETCH_HEAD)" = "$revision"
release_branch="afra-release-$revision"
if ! git show-ref --verify --quiet "refs/heads/$release_branch"; then
  git branch "$release_branch" "$revision"
fi
test "$(git rev-parse "$release_branch")" = "$revision"
git switch "$release_branch"
test "$(git rev-parse HEAD)" = "$revision"

docker image load --input "$release_dir/images.tar.gz"
pg_id=sha256:de3a4eab8fdfa507ea92aac488b916b08089e515db49b055fe71dfa271ba3a28
test "$(docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}}' "$pg_id")" = "$pg_id linux/amd64"
web_image="aroman-coming-soon:$revision"
test "$(docker image inspect --format '{{.Id}}' "$web_image")" = "$(cat "$release_dir/web-image-id")"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.Os}}/{{.Architecture}}' "$web_image")" = "$revision linux/amd64"
```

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

Retain the existing waitlist HTTP 503 gate, including normalized and
trailing-slash paths. The example uses a regex location for those paths.
Verify it takes precedence over any generic proxy location. The existing
canonical header overwrite and upstream already match the AFRA app based on
the supplied host baseline. Apply any required Nginx changes through the
existing vhost configuration, then run `nginx -t && systemctl reload nginx`.
Keep the site definitions and TLS material in place.

## Start and verify the site

Use this block after the import step above for each authorized release.
The commands use the checked-out Git SHA and a fixed loopback port.
Leave the previous site's project and volumes alone. Confirm port 3027 is
available on first install. For updates, `stop web` and `rm -f migrate`
ensure the web stays down until the migration for the selected checkout
succeeds.

```bash
cd /root/dev/aroman/coming-soon-page
export AROMAN_BUILD_REVISION="$(git rev-parse --verify HEAD)" AFRA_WEB_PORT=3027
compose=(docker compose --project-name aroman-afra --env-file /etc/aroman/afra/website.env -f compose.afra.yaml)
"${compose[@]}" config --quiet
test "$("${compose[@]}" config --services | sort | paste -sd ' ' -)" = "db migrate web"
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

## Rollback

For first-install rollback, take down only the AFRA website project using the
initialized `compose` command above. Keep its database volume, images, Git
checkout and secret files for diagnosis and retry.

```bash
"${compose[@]}" down
```

To return to a previous release of this stack, run the import and verification
block with the previously approved SHA and its retained artifacts, then run the
start and verification block. Use a release that supports the current database
schema. This procedure preserves the volume and cannot undo migrations. If no
compatible release is available, keep the website stopped until a fix is ready.
The old host-managed stack is outside this rollback path.

## Retire the legacy host Compose overrides

After deployment and verification, these three exact paths from the previous
AFRA preflight are eligible for removal once the operator confirms they have
no remaining consumers. Keep them if any separate bot operation still uses
them.

- `/root/.config/aroman-inplace/compose.ecr.yaml`
- `/root/.config/aroman-inplace/compose.nginx.yaml`
- `/root/.config/server-maintenance/aroman-db-compat.override.yaml`
