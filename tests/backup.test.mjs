import assert from "node:assert/strict";
import { accessSync, constants, readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const settings = Object.fromEntries(
  [...read("deploy/backup/backup.env.example").matchAll(/^([A-Z_]+)=(.*)$/gm)].map(match => match.slice(1)),
);

test("the timers start scripts that exist and can run", () => {
  for (const unit of ["aroman-backup", "aroman-backup-verify"]) {
    assert.match(read(`deploy/systemd/${unit}.timer`), new RegExp(`^Unit=${unit}\\.service$`, "m"));
    const [, script] = read(`deploy/systemd/${unit}.service`)
      .match(/^ExecStart=\/root\/dev\/aroman\/coming-soon-page\/(scripts\/[a-z-]+\.sh)$/m);
    accessSync(new URL(`../${script}`, import.meta.url), constants.X_OK);
  }
});

test("the backup settings point at the AFRA database", () => {
  assert.match(read("compose.afra.yaml"), new RegExp(`^name: ${settings.AROMAN_DB_PROJECT}$`, "m"));
});

test("a deleted number leaves the backups as soon as the privacy page says", () => {
  // `find -mtime +N` matches after N + 1 days, and the job runs once a day.
  assert.ok(Number(settings.AROMAN_BACKUP_RETENTION_DAYS) + 2 <= 30);
  assert.match(read("src/app/privacy/page.tsx"), /حداکثر تا ۳۰ روز/);
});
