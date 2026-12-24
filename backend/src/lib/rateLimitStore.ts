import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { RequestHandler } from "express";
import { Redis } from "@upstash/redis";

export interface RateLimitInfo {
  totalHits: number;
  resetTime: Date | undefined;
}

export interface RateLimitStore {
  increment(key: string): Promise<RateLimitInfo>;
  decrement(key: string): Promise<void>;
  resetKey(key: string): Promise<void>;
}

/**
 * Local-memory store. Use only for development/tests or as a last-resort fallback
 * when Upstash Redis is not configured. It is NOT shared between serverless instances.
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private counters = new Map<string, { hits: number; resetAt: number }>();

  constructor(private windowMs: number) {}

  private entry(key: string) {
    const now = Date.now();
    const current = this.counters.get(key);
    if (!current || current.resetAt <= now) {
      const fresh = { hits: 0, resetAt: now + this.windowMs };
      this.counters.set(key, fresh);
      return fresh;
    }
    return current;
  }

  async increment(key: string): Promise<RateLimitInfo> {
    const entry = this.entry(key);
    entry.hits += 1;
    return { totalHits: entry.hits, resetTime: new Date(entry.resetAt) };
  }

  async decrement(key: string): Promise<void> {
    const entry = this.counters.get(key);
    if (entry && entry.hits > 0) entry.hits -= 1;
  }

  async resetKey(key: string): Promise<void> {
    this.counters.delete(key);
  }
}

export interface UpstashLikeClient {
  incr(key: string): Promise<number>;
  pexpire(key: string, milliseconds: number): Promise<number>;
  pttl(key: string): Promise<number>;
  get<T = unknown>(key: string): Promise<T | null>;
  decr(key: string): Promise<number>;
  del(key: string): Promise<number>;
}

/**
 * Shared store backed by Upstash Redis (HTTP REST). Works across Vercel serverless instances.
 */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private client: UpstashLikeClient,
    private windowMs: number,
  ) {}

  async increment(key: string): Promise<RateLimitInfo> {
    const hits = Number(await this.client.incr(key));
    if (hits === 1) {
      await this.client.pexpire(key, this.windowMs);
    }
    let ttl = Number(await this.client.pttl(key));
    if (!Number.isFinite(ttl) || ttl <= 0) ttl = this.windowMs;
    return { totalHits: hits, resetTime: new Date(Date.now() + ttl) };
  }

  async decrement(key: string): Promise<void> {
    const current = Number((await this.client.get(key)) ?? 0);
    if (current > 0) await this.client.decr(key);
  }

  async resetKey(key: string): Promise<void> {
    await this.client.del(key);
  }
}

export interface SharedStoreOptions {
  windowMs: number;
  env?: NodeJS.ProcessEnv;
}

/**
 * Returns Upstash REST store when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.
 * Otherwise falls back to memory (dev/test). Production should always configure Upstash.
 */
export function createSharedRateLimitStore(options: SharedStoreOptions): RateLimitStore {
  const env = options.env ?? process.env;
  const url = (env.UPSTASH_REDIS_REST_URL ?? "").trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN ?? "").trim();

  if (url && token) {
    const client = new Redis({ url, token }) as unknown as UpstashLikeClient;
    return new UpstashRateLimitStore(client, options.windowMs);
  }

  if (env.NODE_ENV === "production") {
    console.warn(
      "[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not set. " +
        "Rate limits fall back to local memory and are not shared across serverless instances.",
    );
  }

  return new MemoryRateLimitStore(options.windowMs);
}

/**
 * Wraps a shared store (Upstash) so a Redis outage never takes the API down.
 * If the primary store throws, requests fall back to the in-memory store and
 * the primary store is skipped for a short cool-down to avoid slow requests.
 */
export class FallbackRateLimitStore implements RateLimitStore {
  private memory: MemoryRateLimitStore;
  private disabledUntil = 0;

  constructor(
    private primary: RateLimitStore,
    private windowMs: number,
    private onError?: (err: unknown) => void,
    private retryAfterMs = 60_000,
  ) {
    this.memory = new MemoryRateLimitStore(windowMs);
  }

  private usePrimary(): boolean {
    return Date.now() >= this.disabledUntil;
  }

  private disable(err: unknown): void {
    this.disabledUntil = Date.now() + this.retryAfterMs;
    try {
      this.onError?.(err);
    } catch {
      // Logging must never break the request path.
    }
  }

  async increment(key: string): Promise<RateLimitInfo> {
    if (this.usePrimary()) {
      try {
        return await this.primary.increment(key);
      } catch (err) {
        this.disable(err);
      }
    }
    return this.memory.increment(key);
  }

  async decrement(key: string): Promise<void> {
    if (this.usePrimary()) {
      try {
        await this.primary.decrement(key);
        return;
      } catch (err) {
        this.disable(err);
      }
    }
    await this.memory.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    if (this.usePrimary()) {
      try {
        await this.primary.resetKey(key);
        return;
      } catch (err) {
        this.disable(err);
      }
    }
    await this.memory.resetKey(key);
  }
}

export interface SharedLimiterOptions {
  windowMs: number;
  limit: number;
  prefix: string;
  message: { error: string } | string;
  skipSuccessfulRequests?: boolean;
  env?: NodeJS.ProcessEnv;
}

/**
 * Express rate limiter using a shared store (Upstash when configured).
 * Keys are namespaced by prefix so separate limiters do not collide in Redis.
 */
export function createSharedRateLimiter(options: SharedLimiterOptions): RequestHandler {
  const baseStore = createSharedRateLimitStore({ windowMs: options.windowMs, env: options.env });
  // Upstash failures fall back to memory instead of returning 500 for every request.
  const store =
    baseStore instanceof UpstashRateLimitStore
      ? new FallbackRateLimitStore(baseStore, options.windowMs, (err) => {
          console.warn(
            "[rate-limit] Upstash store failed; using local memory for a short cool-down:",
            err instanceof Error ? err.message : String(err),
          );
        })
      : baseStore;

  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    store: store as any,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    message: options.message,
    keyGenerator: (req: any) => {
      const ip = typeof req.ip === "string" && req.ip.length > 0 ? req.ip : "unknown";
      return `${options.prefix}:${ipKeyGenerator(ip)}`;
    },
  });
}
