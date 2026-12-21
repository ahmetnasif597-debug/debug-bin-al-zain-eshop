import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAdminAuthConfigured,
  getAdminAuthConfig,
  hashAdminPassword,
  isStrongPassword,
  isValidAdminPasswordHash,
  verifyAdminPassword,
} from "../src/lib/adminAuth.js";

// Test-only values. Never real credentials.
const STRONG_TEST_PASSWORD = "Test-Only#Admin2026!";
const WRONG_TEST_PASSWORD = "Wrong-Test#Password2026!";
const WEAK_TEST_PASSWORD = "admin123";

test("strong password policy rejects weak passwords and accepts a strong one", () => {
  assert.equal(isStrongPassword(WEAK_TEST_PASSWORD), false);
  assert.equal(isStrongPassword("alllowercase12345!"), false);
  assert.equal(isStrongPassword("ALLUPPERCASE12345!"), false);
  assert.equal(isStrongPassword("NoDigitsHereAtAll!"), false);
  assert.equal(isStrongPassword("NoSymbolsHere2026"), false);
  assert.equal(isStrongPassword("short1!Aa"), false);
  assert.equal(isStrongPassword(STRONG_TEST_PASSWORD), true);
});

test("bcrypt hash validation requires cost >= 12 and a real bcrypt format", () => {
  assert.equal(isValidAdminPasswordHash(""), false);
  assert.equal(isValidAdminPasswordHash("plain-text-password"), false);
  assert.equal(isValidAdminPasswordHash("$2b$10$" + "a".repeat(53)), false);
  assert.equal(isValidAdminPasswordHash("$2b$12$" + "a".repeat(53)), true);
  assert.equal(isValidAdminPasswordHash("$2a$14$" + "a".repeat(53)), true);
});

test("production fails fast without a valid ADMIN_PASSWORD_HASH", () => {
  assert.throws(() => assertAdminAuthConfigured({ NODE_ENV: "production" }));
  // Plain-text is rejected in production even when strong.
  assert.throws(() =>
    assertAdminAuthConfigured({ NODE_ENV: "production", ADMIN_PASSWORD: STRONG_TEST_PASSWORD }),
  );
  // Invalid hash is rejected.
  assert.throws(() =>
    assertAdminAuthConfigured({ NODE_ENV: "production", ADMIN_PASSWORD_HASH: "$2b$10$" + "a".repeat(53) }),
  );
  assert.equal(
    getAdminAuthConfig({ NODE_ENV: "production", ADMIN_PASSWORD: STRONG_TEST_PASSWORD }).mode,
    "unconfigured",
  );
});

test("production accepts a valid bcrypt hash and verifies against it", async () => {
  const hash = await hashAdminPassword(STRONG_TEST_PASSWORD);
  assert.equal(isValidAdminPasswordHash(hash), true);

  const env = { NODE_ENV: "production", ADMIN_PASSWORD_HASH: hash };
  assert.doesNotThrow(() => assertAdminAuthConfigured(env));
  assert.equal(getAdminAuthConfig(env).mode, "hash");

  assert.equal(await verifyAdminPassword(STRONG_TEST_PASSWORD, env), true);
  assert.equal(await verifyAdminPassword(WRONG_TEST_PASSWORD, env), false);
});

test("weak password cannot be hashed for admin use", async () => {
  await assert.rejects(() => hashAdminPassword(WEAK_TEST_PASSWORD));
});

test("development allows a strong plain password only", async () => {
  const env = { NODE_ENV: "development", ADMIN_PASSWORD: STRONG_TEST_PASSWORD };
  assert.doesNotThrow(() => assertAdminAuthConfigured(env));
  assert.equal(getAdminAuthConfig(env).mode, "plain-dev");
  assert.equal(await verifyAdminPassword(STRONG_TEST_PASSWORD, env), true);
  assert.equal(await verifyAdminPassword(WRONG_TEST_PASSWORD, env), false);

  assert.throws(() =>
    assertAdminAuthConfigured({ NODE_ENV: "development", ADMIN_PASSWORD: WEAK_TEST_PASSWORD }),
  );
});

test("unconfigured admin credentials always reject login", async () => {
  const env = { NODE_ENV: "development" } as NodeJS.ProcessEnv;
  assert.equal(getAdminAuthConfig(env).mode, "unconfigured");
  assert.equal(await verifyAdminPassword(STRONG_TEST_PASSWORD, env), false);
});
