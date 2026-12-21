import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {
  MemoryRateLimitStore,
  UpstashRateLimitStore,
  createSharedRateLimitStore,
  createSharedRateLimiter,
  type UpstashLikeClient,
} from "../src/lib/rateLimitStore.js";

function createFakeUpstash() {
  const data = new Map<string, { value: number; expiresAt: number }>();
  const calls = { pexpire: 0 };
  const client: UpstashLikeClient = {
    async incr(key) {
      const item = data.get(key);
      const next = (item ? item.value : 0) + 1;
      data.set(key, { value: next, expiresAt: item?.expiresAt ?? 0 });
      return next;
    },
    async pexpire(key, ms) {
      calls.pexpire += 1;
      const item = data.get(key);
      if (!item) return 0;
      item.expiresAt = Date.now() + ms;
      return 1;
    },
    async pttl(key) {
      const item = data.get(key);
      if (!item || !item.expiresAt) return -2;
      return Math.max(0, item.expiresAt - Date.now());
    },
    async get<T = unknown>(key: string) {
      const item = data.get(key);
      return (item ? item.value : null) as T | null;
    },
    async decr(key) {
      const item = data.get(key);
      if (!item) return 0;
      item.value -= 1;
      return item.value;
    },
    async del(key) {
      return data.delete(key) ? 1 : 0;
    },
  };
  return { client, calls, data };
}

test("memory store counts, decrements and resets", async () => {
  const store = new MemoryRateLimitStore(1000);
  const first = await store.increment("k:1");
  const second = await store.increment("k:1");
  assert.equal(first.totalHits, 1);
  assert.equal(second.totalHits, 2);
  assert.ok(second.resetTime instanceof Date);
  await store.decrement("k:1");
  assert.equal((await store.increment("k:1")).totalHits, 2);
  await store.resetKey("k:1");
  assert.equal((await store.increment("k:1")).totalHits, 1);
});

test("memory store window expires", async () => {
  const store = new MemoryRateLimitStore(20);
  await store.increment("k:expire");
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal((await store.increment("k:expire")).totalHits, 1);
});

test("upstash store shares counters, sets TTL once and is safe on decrement/reset", async () => {
  const { client, calls, data } = createFakeUpstash();
  const store = new UpstashRateLimitStore(client, 60_000);

  const first = await store.increment("orders-create:1.2.3.4");
  assert.equal(first.totalHits, 1);
  assert.equal(calls.pexpire, 1);
  assert.ok(first.resetTime && first.resetTime.getTime() > Date.now());

  const second = await store.increment("orders-create:1.2.3.4");
  assert.equal(second.totalHits, 2);
  assert.equal(calls.pexpire, 1, "TTL must be set only when the counter is created");

  await store.decrement("orders-create:1.2.3.4");
  assert.equal(data.get("orders-create:1.2.3.4")?.value, 1);

  // Never goes negative.
  await store.decrement("orders-create:missing");
  assert.equal(data.has("orders-create:missing"), false);

  await store.resetKey("orders-create:1.2.3.4");
  assert.equal(data.has("orders-create:1.2.3.4"), false);
  assert.equal((await store.increment("orders-create:1.2.3.4")).totalHits, 1);
});

test("shared store uses memory when Upstash env is absent and Upstash when present", () => {
  const memory = createSharedRateLimitStore({ windowMs: 1000, env: { NODE_ENV: "test" } });
  assert.ok(memory instanceof MemoryRateLimitStore);

  const shared = createSharedRateLimitStore({
    windowMs: 1000,
    env: {
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://example-upstash.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token-not-real",
    },
  });
  assert.ok(shared instanceof UpstashRateLimitStore);
});

test("rate limiter middleware returns 429 after the limit", async () => {
  const app = express();
  const limiter = createSharedRateLimiter({
    windowMs: 60_000,
    limit: 2,
    prefix: "test-orders",
    message: { error: "too many" },
    env: { NODE_ENV: "test" },
  });
  app.post("/api/orders", limiter, (_req, res) => {
    res.json({ ok: true });
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  try {
    const call = () =>
      fetch(`http://127.0.0.1:${port}/api/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal((await call()).status, 200);
    assert.equal((await call()).status, 200);
    const third = await call();
    assert.equal(third.status, 429);
    const body = (await third.json()) as { error?: string };
    assert.equal(body.error, "too many");
  } finally {
    server.close();
  }
});
