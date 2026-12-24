import assert from "node:assert/strict";
import test from "node:test";
import { shouldStartBackend } from "./dev-backend.mjs";

test("a configured proxy target never starts a second backend", async () => {
  let probes = 0;
  for (const key of ["BACKEND_PROXY_URL", "BACKEND_DEVELOPMENT_URL"]) {
    assert.equal(await shouldStartBackend({ [key]: "http://example.test" }, () => probes++), false);
  }
  assert.equal(probes, 0);
});

test("an existing listener wins even if its database or PHP is not ready", async () => {
  for (const status of [200, 502, 503]) {
    let probe;
    const start = await shouldStartBackend({}, async (url, options) => {
      probe = [url, options.method];
      return new Response(null, { status });
    });
    assert.deepEqual(probe, ["http://127.0.0.1:8000/health", "HEAD"]);
    assert.equal(start, false);
  }
});

test("standalone mode only starts PHP when the port explicitly refuses connections", async () => {
  const failing = code => async () => { throw new Error("Request failed", { cause: { code } }); };
  assert.equal(await shouldStartBackend({}, failing("ECONNREFUSED")), true);
  assert.equal(await shouldStartBackend({}, failing("ETIMEDOUT")), false);
});
