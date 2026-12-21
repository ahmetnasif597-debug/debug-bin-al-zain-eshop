import { createHash, timingSafeEqual } from "node:crypto";

export interface CronAuthResult {
  ok: boolean;
  status?: 401 | 503;
  error?: string;
}

/**
 * Fail-closed check for cron endpoints.
 * - No CRON_SECRET configured: reject (503), never run unprotected.
 * - Missing or malformed Authorization header: 401.
 * - Constant-time comparison of "Bearer <secret>".
 */
export function isCronAuthorized(
  authHeader: string | string[] | undefined,
  secret: string | undefined,
): CronAuthResult {
  const expectedSecret = typeof secret === "string" ? secret.trim() : "";
  if (!expectedSecret) {
    return { ok: false, status: 503, error: "Cron endpoint is not configured" };
  }

  const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (typeof headerValue !== "string") {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const match = /^Bearer\s+(\S+)$/.exec(headerValue.trim());
  if (!match) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const provided = createHash("sha256").update(match[1], "utf8").digest();
  const expected = createHash("sha256").update(expectedSecret, "utf8").digest();
  if (timingSafeEqual(provided, expected)) {
    return { ok: true };
  }
  return { ok: false, status: 401, error: "Unauthorized" };
}
