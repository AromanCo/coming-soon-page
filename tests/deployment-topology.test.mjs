import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { test } from "node:test";

const composeEnv = {
  PATH: process.env.PATH ?? "/usr/bin:/bin",
  HOME: process.env.HOME ?? "/tmp",
  DOCKER_HOST: "unix:///var/run/docker.sock",
  COMPOSE_PROJECT_NAME: "aroman-compose-test",
  POSTGRES_USER: "synthetic-db-admin",
  POSTGRES_PASSWORD: "synthetic-db-password",
  POSTGRES_DB: "aroman_test",
  DATABASE_URL: "postgres://synthetic:synthetic@db:5432/aroman_test",
  DATABASE_SSL: "false",
  WAITLIST_HASH_SECRET: "synthetic-waitlist-secret",
  POSTGRES_ADMIN_USER: "synthetic-db-admin",
  POSTGRES_MIGRATION_USER: "synthetic-db-migrate",
  POSTGRES_APP_USER: "synthetic-db-app",
  SCENT_BOT_IMAGE_TAG: "test",
  SCENT_BOT_SOURCE_REVISION: "6c99b9a446bf6654f8062234d045c0420607ef76",
  AROMAN_SECRETS_DIR: "/tmp/aroman-synthetic-secrets",
  AFRA_PRIVATE_DB_HOST: "afra-private.example.invalid",
  AFRA_PRIVATE_DB_PORT: "55432",
  AROMAN_CADDY_IMAGE: "caddy:test@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  AROMAN_DOMAIN: "example.invalid",
  AROMAN_BUILD_REVISION: "38158694f00cdb7e23e5025b3462fb5da2ae0883",
  NEXT_PUBLIC_SITE_URL: "https://example.invalid",
  NEXT_PUBLIC_PRIVACY_EMAIL: "privacy@example.invalid",
};

function config(files, profile) {
  const args = ["compose"];
  if (profile) args.push("--profile", profile);
  for (const file of files) args.push("-f", file);
  args.push("config", "--format", "json");
  return JSON.parse(execFileSync("docker", args, { encoding: "utf8", env: composeEnv }));
}

test("Sweden Compose renders as one Telegram worker and no database, website or migration", () => {
  const rendered = config(["compose.sweden.telegram.yaml"]);
  assert.deepEqual(Object.keys(rendered.services), ["telegram-bot"]);
  const worker = rendered.services["telegram-bot"];
  assert.equal(worker.environment.PGHOST, "afra-private.example.invalid");
  assert.equal(worker.environment.PGPORT, "55432");
  assert.equal(worker.environment.PGDATABASE, "aroman_test");
  assert.equal(worker.environment.PGUSER, "aroman_bot_telegram");
  assert.equal(worker.environment.DATABASE_SSL, "false");
  assert.equal(worker.build.args.BOT_SOURCE_REVISION, composeEnv.SCENT_BOT_SOURCE_REVISION);
  assert.deepEqual(Object.keys(worker.networks), ["aroman-telegram"]);
  assert.equal(rendered.networks["aroman-telegram"].name, "aroman-telegram");
  assert.equal(rendered.networks["aroman-telegram"].external, true);
  assert.equal(rendered.networks.default, undefined);
  assert.equal(worker.ports, undefined);
  assert.deepEqual(worker.command, ["node", "scripts/run-scent-companion.mjs", "telegram"]);
  assert.equal(worker.restart, "unless-stopped");
  assert.equal(worker.stop_grace_period, "45s");
  assert.equal(worker.init, true);
  assert.equal(worker.read_only, true);
  assert.deepEqual(worker.security_opt, ["no-new-privileges:true"]);
  assert.deepEqual(worker.cap_drop, ["ALL"]);
  assert.equal(worker.environment.TELEGRAM_BOT_TOKEN_FILE, "/run/secrets/telegram_bot_token");
  assert.equal(worker.environment.TELEGRAM_BOT_DATABASE_PASSWORD_FILE, "/run/secrets/db_telegram_bot_password");
  assert.deepEqual(worker.secrets.map(secret => secret.source).sort(), ["db_telegram_bot_password", "telegram_bot_token"]);
  assert.equal(rendered.secrets.telegram_bot_token.file, "/tmp/aroman-synthetic-secrets/telegram_bot_token");
  assert.equal(rendered.secrets.db_telegram_bot_password.file, "/tmp/aroman-synthetic-secrets/db_telegram_bot_password");
});

test("Afra Bale overlay preserves web/database/migration and uses the existing backend network", () => {
  const base = config(["compose.yaml"]);
  const merged = config(["compose.yaml", "compose.afra.bale.yaml"], "bale");
  assert.deepEqual(merged.services.web, base.services.web);
  assert.deepEqual(merged.services.db, base.services.db);
  assert.deepEqual(merged.services.migrate, base.services.migrate);
  const defaults = config(["compose.yaml", "compose.afra.bale.yaml"]);
  assert.deepEqual(Object.keys(defaults.services).sort(), Object.keys(base.services).sort());
  assert.equal(defaults.services["bale-bot"], undefined);
  assert.equal(defaults.services["telegram-bot"], undefined);
  assert.ok(merged.services["bale-bot"]);
  assert.equal(merged.services["telegram-bot"], undefined);
  assert.equal(merged.services.db.ports, undefined);
  const worker = merged.services["bale-bot"];
  assert.equal(worker.ports, undefined);
  assert.deepEqual(Object.keys(merged.services.db.networks), Object.keys(base.services.db.networks));
  assert.deepEqual(Object.keys(worker.networks).sort(), ["backend", "bot-egress"]);
  assert.ok(Object.hasOwn(worker.networks, "backend"));
  assert.ok(Object.hasOwn(worker.networks, "bot-egress"));
  assert.equal(merged.services.db.networks["bot-egress"], undefined);
  assert.equal(merged.networks["afra-bot-database"], undefined);
  assert.deepEqual(merged.networks.backend, base.networks.backend);
  assert.equal(worker.environment.PGHOST, "db");
  assert.equal(worker.environment.PGPORT, "5432");
  assert.equal(worker.environment.PGDATABASE, "aroman_test");
  assert.equal(worker.environment.PGUSER, "aroman_bot_bale");
  assert.equal(worker.build.args.BOT_SOURCE_REVISION, composeEnv.SCENT_BOT_SOURCE_REVISION);
  assert.equal(worker.environment.BALE_BOT_TOKEN_FILE, "/run/secrets/bale_bot_token");
  assert.equal(worker.environment.BALE_BOT_DATABASE_PASSWORD_FILE, "/run/secrets/db_bale_bot_password");
  assert.equal(worker.read_only, true);
  assert.deepEqual(worker.security_opt, ["no-new-privileges:true"]);
  assert.deepEqual(worker.cap_drop, ["ALL"]);
  assert.equal(worker.restart, "unless-stopped");
  assert.equal(worker.stop_grace_period, "45s");
  assert.equal(worker.init, true);
  assert.deepEqual(worker.command, ["node", "scripts/run-scent-companion.mjs", "bale"]);
  assert.equal(worker.depends_on, undefined);
  assert.deepEqual(worker.secrets.map(secret => secret.source).sort(), ["bale_bot_token", "db_bale_bot_password"]);
  assert.equal(merged.secrets.bale_bot_token.file, "/tmp/aroman-synthetic-secrets/bale_bot_token");
  assert.equal(merged.secrets.db_bale_bot_password.file, "/tmp/aroman-synthetic-secrets/db_bale_bot_password");
  assert.ok(!Object.keys(merged.services).some(name => /backup/i.test(name)));
});

test("workers never receive privileged database identities and roles are an explicit profile", () => {
  const defaults = config(["compose.prod.yaml", "compose.prod.bots.yaml"]);
  assert.equal(defaults.services["bale-bot"], undefined);
  assert.equal(defaults.services["telegram-bot"], undefined);
  assert.equal(defaults.services["bot-db-roles"], undefined);

  const merged = config(["compose.prod.yaml", "compose.prod.bots.yaml"], "bale");
  const worker = merged.services["bale-bot"];
  assert.equal(worker.environment.PGUSER, "aroman_bot_bale");
  assert.equal(worker.environment.POSTGRES_ADMIN_USER, undefined);
  assert.equal(worker.environment.POSTGRES_MIGRATION_USER, undefined);
  assert.equal(merged.services["telegram-bot"], undefined);
  assert.equal(merged.services["bot-db-roles"], undefined);
  assert.equal(merged.services.db.ports, undefined);
  assert.ok(!Object.keys(merged.services).some(name => /backup/i.test(name)));

  const roleSetup = config(["compose.prod.yaml", "compose.prod.bots.yaml"], "provision-bot-roles");
  assert.ok(roleSetup.services["bot-db-roles"]);
  assert.equal(roleSetup.services["bale-bot"], undefined);
});

test("AFRA runs only the website and its isolated database dependencies", () => {
  const rendered = config(["compose.afra.yaml"]);
  const { db, migrate, web } = rendered.services;

  assert.deepEqual(Object.keys(rendered.services).sort(), ["db", "migrate", "web"]);
  assert.deepEqual(Object.keys(rendered.volumes), ["postgres_data"]);
  assert.deepEqual(Object.keys(rendered.networks).sort(), ["database", "ingress"]);
  assert.equal(rendered.networks.database.internal, true);
  assert.deepEqual(Object.keys(db.networks), ["database"]);
  assert.deepEqual(Object.keys(migrate.networks), ["database"]);
  assert.deepEqual(Object.keys(web.networks).sort(), ["database", "ingress"]);

  assert.equal(db.image, "docker.io/library/postgres:16.16-alpine@sha256:a21b89cba8b1d2fde2c32d6bf5b50d540ab370ac05e93dfc63ad36a8893341ae");
  assert.equal(migrate.image, db.image);
  for (const service of [db, migrate, web]) {
    assert.equal(service.platform, "linux/amd64");
    assert.equal(service.pull_policy, "never");
    assert.deepEqual(service.security_opt, ["no-new-privileges:true"]);
    assert.deepEqual(service.logging, { driver: "local", options: { "max-size": "10m", "max-file": "5" } });
  }
  assert.equal(db.ports, undefined);
  assert.equal(migrate.ports, undefined);
  assert.match(db.healthcheck.test[1], /pg_isready -h 127\.0\.0\.1/);
  assert.equal(migrate.depends_on.db.condition, "service_healthy");
  assert.equal(migrate.user, "70:70");
  assert.deepEqual(migrate.cap_drop, ["ALL"]);
  assert.equal(migrate.cap_add, undefined);

  assert.equal(web.image, `aroman-coming-soon:${composeEnv.AROMAN_BUILD_REVISION}`);
  assert.equal(web.build.args.AROMAN_BUILD_REVISION, composeEnv.AROMAN_BUILD_REVISION);
  assert.equal(web.depends_on.migrate.condition, "service_completed_successfully");
  assert.equal(web.environment.CLIENT_IP_MODE, "nginx");
  assert.equal(web.environment.ALLOW_INSECURE_CLIENT_IP_HEADERS, "false");
  assert.equal(web.environment.DATABASE_USE_LEAST_PRIVILEGE_FUNCTIONS, "true");
  assert.equal(web.read_only, true);
  assert.equal(web.user, "1000:1000");
  assert.deepEqual(web.cap_drop, ["ALL"]);
  assert.deepEqual(web.secrets.map(({ source }) => source).sort(), ["db_app_password", "waitlist_hash_secret"]);
  assert.equal(web.ports.length, 1);
  const { host_ip, published, target, protocol } = web.ports[0];
  assert.deepEqual({ host_ip, published, target, protocol }, {
    host_ip: "127.0.0.1", published: "3027", target: 3000, protocol: "tcp",
  });
});
