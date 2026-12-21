import test from "node:test";
import assert from "node:assert/strict";
import { isCronAuthorized } from "../src/lib/cronAuth.js";

// Test-only value. Never a real secret.
const TEST_SECRET = "test-only-cron-secret-value";

test("cron fails closed when CRON_SECRET is missing", () => {
  assert.deepEqual(isCronAuthorized(`Bearer ${TEST_SECRET}`, undefined), {
    ok: false,
    status: 503,
    error: "Cron endpoint is not configured",
  });
  assert.equal(isCronAuthorized(`Bearer ${TEST_SECRET}`, "").ok, false);
  assert.equal(isCronAuthorized(`Bearer ${TEST_SECRET}`, "   ").ok, false);
});

test("cron rejects wrong secret, missing header and malformed header", () => {
  assert.deepEqual(isCronAuthorized("Bearer wrong-secret", TEST_SECRET), {
    ok: false,
    status: 401,
    error: "Unauthorized",
  });
  assert.equal(isCronAuthorized(undefined, TEST_SECRET).ok, false);
  assert.equal(isCronAuthorized("", TEST_SECRET).ok, false);
  assert.equal(isCronAuthorized(TEST_SECRET, TEST_SECRET).ok, false);
  assert.equal(isCronAuthorized(`Basic ${TEST_SECRET}`, TEST_SECRET).ok, false);
  assert.equal(isCronAuthorized(`Bearer ${TEST_SECRET} extra`, TEST_SECRET).ok, false);
  assert.equal(isCronAuthorized(`Bearer ${TEST_SECRET}`, TEST_SECRET).ok, true);
});

test("cron accepts the exact Bearer secret", () => {
  assert.deepEqual(isCronAuthorized(`Bearer ${TEST_SECRET}`, TEST_SECRET), { ok: true });
});
