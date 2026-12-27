import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";

const nginx = readFileSync(new URL("../deploy/nginx/aroman-afra.conf.example", import.meta.url), "utf8");

const headersIn = (text) =>
  Object.fromEntries([...text.matchAll(/^\s*add_header (\S+) "([^"]*)" always;/gmu)].map(([, name, value]) => [name, value]));
const directives = (policy) =>
  Object.fromEntries(policy.split("; ").map((part) => [part.split(" ")[0], part.split(" ").slice(1).join(" ")]));

test("the Mini App keeps every security header of the site, and opens only what the messengers need", () => {
  const block = nginx.match(/^location \^~ \/mini\/ \{\n([\s\S]+?)\n\}/mu)[1];
  const { "Content-Security-Policy": miniPolicy, ...mini } = headersIn(block);
  const { "Content-Security-Policy": sitePolicy, "X-Frame-Options": framing, ...site } = headersIn(nginx.replace(block, ""));

  assert.equal(framing, "DENY");
  assert.deepEqual(mini, site);
  assert.deepEqual(directives(miniPolicy), {
    ...directives(sitePolicy),
    "frame-ancestors": "https://web.telegram.org https://*.bale.ai",
    "script-src": `${directives(sitePolicy)["script-src"]} https://tapi.bale.ai`,
  });
});
