import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

const { TEST_BASE_URL: baseUrl, TEST_DB_CONTAINER: container, TEST_DB_USER: user, TEST_DB_NAME: database } = process.env;
const enabled = Boolean(baseUrl && container && user && database);

const psql = (sql) =>
  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-X", "--set", "ON_ERROR_STOP=1", "-U", user, "-d", database, "-At", "-c", sql],
    { encoding: "utf8" },
  ).trim();

async function send(path, method, body, address) {
  const response = await globalThis.fetch(baseUrl + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "aroman-integration-test",
      "X-Forwarded-For": address,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}

const mid = { top: "mid", heart: "mid", base: "mid" };
const perfume = (name, values = {}) => ({ name, top: "lemon", heart: "rose", base: "cedar", amounts: mid, ...values });
const save = (phone, value, address, extra = {}) =>
  send("/api/perfumes", "POST", { phone, consent: true, website: "", perfume: value, ...extra }, address);
const rowsOf = (phone) =>
  psql(
    `SELECT string_agg(p.name, ',' ORDER BY p.saved_at) FROM coming_soon_perfumes p JOIN waitlist_subscriptions s ON s.id = p.subscription_id WHERE s.phone_e164 = '${phone}'`,
  );

test("perfumes are kept, changed and shown", { skip: enabled ? false : "Docker integration environment is not configured" }, async (t) => {
  psql("DELETE FROM waitlist_subscriptions WHERE phone_e164 LIKE '+98912000003_'");
  psql("TRUNCATE TABLE waitlist_rate_limits");
  let first;

  await t.test("refuses what is not a perfume, a number or a person", async () => {
    const address = "203.0.113.60";
    for (const [body, code] of [
      [{ phone: "02112345678" }, "INVALID_PHONE"],
      [{ consent: false }, "CONSENT_REQUIRED"],
      [{ website: "bot" }, "INVALID_REQUEST"],
      [{ perfume: perfume("باران", { top: "rose" }) }, "INVALID_REQUEST"],
      [{ perfume: perfume("ب".repeat(15)) }, "INVALID_REQUEST"],
      [{ perfume: null }, "INVALID_REQUEST"],
    ]) {
      const refused = await save("09120000030", perfume("باران"), address, body);
      assert.equal(refused.status, 400, JSON.stringify(body));
      assert.equal(refused.body.code, code);
    }
    assert.equal(psql("SELECT count(*) FROM waitlist_subscriptions WHERE phone_e164 = '+989120000030'"), "0");
  });

  await t.test("keeps a perfume under a new number, with consent", async () => {
    first = await save("۰۹۱۲۰۰۰۰۰۳۱", perfume(" باران "), "203.0.113.61");
    assert.equal(first.status, 201);
    assert.equal(first.headers.get("cache-control"), "no-store");
    assert.deepEqual(Object.keys(first.body).sort(), ["code", "token"]);
    assert.match(first.body.code, /^ARM-[2-9A-HJKMNP-TV-Z]{5}$/u);
    assert.equal(rowsOf("+989120000031"), "باران");
    assert.equal(
      psql("SELECT marketing_consent::text || '|' || source FROM waitlist_subscriptions WHERE phone_e164 = '+989120000031'"),
      "true|coming-soon",
    );
    assert.equal(
      psql(`SELECT count(*) FROM coming_soon_perfumes WHERE edit_token_hash = '${first.body.token}'`),
      "0",
      "the token itself is never stored",
    );
  });

  await t.test("a known number gets the same kind of answer, and nothing is lost", async () => {
    const second = await save("09120000031", perfume("یلدا"), "203.0.113.62");
    assert.equal(second.status, 201);
    assert.deepEqual(Object.keys(second.body).sort(), Object.keys(first.body).sort());
    assert.notEqual(second.body.code, first.body.code);
    assert.equal(rowsOf("+989120000031"), "باران,یلدا");
  });

  await t.test("only the browser that kept it can change it", async () => {
    const address = "203.0.113.63";
    const path = `/api/perfumes/${first.body.code}`;
    const changed = perfume("مهر", { heart: "jasmine" });
    for (const token of ["A".repeat(43), "", undefined, 5]) {
      const refused = await send(path, "PUT", { token, perfume: changed }, address);
      assert.equal(refused.status, 404);
      assert.equal(refused.body.code, "PERFUME_NOT_FOUND");
    }
    assert.equal((await send("/api/perfumes/ARM-22222", "PUT", { token: first.body.token, perfume: changed }, address)).status, 404);
    assert.equal((await send(path, "PUT", { token: first.body.token, perfume: perfume("") }, address)).status, 400);

    const accepted = await send(path, "PUT", { token: first.body.token, perfume: changed }, address);
    assert.equal(accepted.status, 200);
    assert.deepEqual(accepted.body, { code: first.body.code });
    assert.equal(rowsOf("+989120000031"), "یلدا,مهر");
  });

  await t.test("the shared page shows the perfume and never the number", async () => {
    const page = await globalThis.fetch(`${baseUrl}/c/${first.body.code}`);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(html, /مهر/u);
    assert.match(html, /name="robots" content="noindex/u);
    assert.doesNotMatch(html, /9120000031/u);
    assert.equal((await globalThis.fetch(`${baseUrl}/c/ARM-22222`)).status, 404);
    assert.equal((await globalThis.fetch(`${baseUrl}/c/%27%20OR%201=1`)).status, 404);
  });

  await t.test("counts steps without storing who took them", async () => {
    const total = () => Number(psql("SELECT coalesce(sum(total), 0) FROM coming_soon_daily_counts WHERE event = 'card_share'"));
    const before = total();
    assert.equal((await send("/api/events", "POST", { event: "card_share" }, "203.0.113.64")).status, 204);
    assert.equal(total(), before + 1);
    for (const event of ["perfume_save", "anything", null]) {
      assert.equal((await send("/api/events", "POST", { event }, "203.0.113.64")).status, 400);
    }
    assert.equal(
      psql("SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = 'coming_soon_daily_counts'"),
      "day,event,total",
    );
  });

  await t.test("too many saves from one address are slowed down", async () => {
    psql("TRUNCATE TABLE waitlist_rate_limits");
    const attempts = await Promise.all(
      Array.from({ length: 21 }, () => save("09120000032", perfume("مهر"), "203.0.113.65")),
    );
    const statuses = attempts.map(({ status }) => status).sort();
    assert.deepEqual([statuses[0], statuses[19], statuses[20]], [201, 201, 429]);
    // Behind the production proxy every local test shares one address.
    psql("TRUNCATE TABLE waitlist_rate_limits");
  });

  await t.test("a Telegram account has one perfume, the last, and can be untied", () => {
    const codes = psql("SELECT p.code FROM coming_soon_perfumes p JOIN waitlist_subscriptions s ON s.id = p.subscription_id WHERE s.phone_e164 = '+989120000031' ORDER BY p.saved_at").split("\n");
    const link = (account, code) => psql(`SELECT aroman_link_telegram(${account}, '${code}', TRUE)`);
    const kept = () => psql("SELECT string_agg(telegram_user_id || ':' || code, ',' ORDER BY telegram_user_id) FROM aroman_telegram_perfumes(ARRAY[7000000001, 7000000002, 7000000003])");
    for (const code of codes) link(7_000_000_001, code);
    link(7_000_000_002, codes[0]);
    link(7_000_000_003, "ARM-22222");
    assert.equal(kept(), `7000000001:${codes.at(-1)},7000000002:${codes[0]}`);
    psql("SELECT aroman_forget_telegram(7000000002)");
    assert.equal(kept(), `7000000001:${codes.at(-1)}`);
    assert.equal(psql(`SELECT count(*) FROM coming_soon_perfumes WHERE code = '${codes[0]}'`), "1", "the perfume stays with its number");
  });

  await t.test("deleting a number deletes its perfumes, and their Telegram accounts", () => {
    psql("DELETE FROM waitlist_subscriptions WHERE phone_e164 LIKE '+98912000003_'");
    assert.equal(psql(`SELECT count(*) FROM coming_soon_perfumes WHERE code = '${first.body.code}'`), "0");
    assert.equal(psql("SELECT count(*) FROM coming_soon_telegram_perfumes WHERE telegram_user_id = 7000000001"), "0");
  });
});
