import assert from "node:assert/strict";
import process from "node:process";
import { test } from "node:test";
import { getClientNetworkIdentity } from "../src/lib/client-ip.ts";

for (const mode of ["nginx", "caddy"]) {
  test(`${mode} trusts only one valid canonical client IP`, (t) => {
    const originalEnv = process.env;
    process.env = { ...originalEnv, CLIENT_IP_MODE: mode, ALLOW_INSECURE_CLIENT_IP_HEADERS: "true" };
    t.after(() => { process.env = originalEnv; });
    const identity = (canonical) => {
      const headers = new globalThis.Headers({
        "X-Forwarded-For": "198.51.100.10",
        "X-Real-IP": "198.51.100.11",
        Forwarded: "for=198.51.100.12",
      });
      if (canonical) headers.set("X-Aroman-Client-IP", canonical);
      return getClientNetworkIdentity(new globalThis.Request("https://example.test", { headers }));
    };

    for (const ip of ["192.0.2.1", "2001:db8::1"]) {
      assert.equal(identity(ip), ip);
    }
    for (const invalid of [undefined, "192.0.2.1, 198.51.100.10", "192.0.2.1:1234", "invalid"]) {
      assert.equal(identity(invalid), null);
    }
  });
}
