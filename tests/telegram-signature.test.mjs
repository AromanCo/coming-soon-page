import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { URLSearchParams } from "node:url";
import { accountIn, contactIn, isWebAppKey, readSignedData } from "../src/lib/telegram/signed-data.ts";

const KEY = createHmac("sha256", "WebAppData").update("12345:a-made-up-token").digest("hex");
const NOW = 1_800_000_000_000;
const seconds = NOW / 1000;

/** Signs the way Telegram documents it. */
function sign(values, key = KEY) {
  const text = Object.keys(values).sort().map((name) => `${name}=${values[name]}`).join("\n");
  const hash = createHmac("sha256", globalThis.Buffer.from(key, "hex")).update(text).digest("hex");
  return new URLSearchParams({ ...values, hash }).toString();
}

test("what Telegram signs is read, with its account and number", () => {
  const user = JSON.stringify({ id: 6_000_000_001, first_name: "بهار + یلدا & مهر" });
  const launch = readSignedData(sign({ auth_date: seconds - 3600, user, signature: "x" }), KEY, 86_400, NOW);
  assert.equal(accountIn(launch), 6_000_000_001);

  for (const number of ["989121234567", "+989121234567"]) {
    const contact = JSON.stringify({ user_id: 42, first_name: "بهار", phone_number: number });
    const signed = readSignedData(sign({ auth_date: seconds, contact }), KEY, 900, NOW);
    assert.deepEqual(contactIn(signed), { account: 42, phone: "+989121234567" });
  }
});

test("forged, changed, old and broken data is refused", () => {
  const good = sign({ auth_date: seconds, user: JSON.stringify({ id: 42 }) });
  const otherKey = createHmac("sha256", "WebAppData").update("999:another-token").digest("hex");
  for (const [what, raw] of [
    ["another bot", sign({ auth_date: seconds, user: JSON.stringify({ id: 42 }) }, otherKey)],
    ["another account", good.replace("42", "43")],
    ["a field more", `${good}&admin=1`],
    ["a field twice", `${good}&auth_date=${seconds}`],
    ["no hash", good.replace(/&hash=.*/u, "")],
    ["a short hash", good.slice(0, -2)],
    ["too old", sign({ auth_date: seconds - 901, user: "{}" })],
    ["from the future", sign({ auth_date: seconds + 120, user: "{}" })],
    ["no date", sign({ user: "{}" })],
    ["nothing", ""],
  ]) assert.equal(readSignedData(raw, KEY, 900, NOW), null, what);

  assert.ok(readSignedData(good, KEY, 900, NOW));
  for (const user of ["", "null", "[]", '{"id":"42"}', '{"id":-1}', '{"id":1.5}']) {
    assert.equal(accountIn(new URLSearchParams({ user })), null, user);
  }
  assert.equal(contactIn(new URLSearchParams({ contact: '{"user_id":42}' })), null);
  assert.equal(isWebAppKey("12345:a-made-up-token"), false, "the token itself is not a key");
});
