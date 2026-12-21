import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_ADMIN_PASSWORD_LENGTH = 12;
export const MIN_BCRYPT_COST = 12;

// bcrypt hash: $2a$ / $2b$ / $2y$ + cost (2 digits) + 22 salt chars + 31 hash chars
const BCRYPT_HASH_RE = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;

export type AdminAuthMode = "hash" | "plain-dev" | "unconfigured" | "invalid";

export interface AdminAuthConfig {
  mode: AdminAuthMode;
  hash: string;
  plain: string;
  isProduction: boolean;
}

/**
 * Strong password policy for the admin panel:
 * at least 12 chars, with upper case, lower case, a digit and a symbol.
 */
export function isStrongPassword(password: unknown): boolean {
  if (typeof password !== "string") return false;
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH || password.length > 200) return false;
  return (
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

/**
 * Valid bcrypt hash with a cost of at least 12.
 */
export function isValidAdminPasswordHash(hash: unknown): boolean {
  if (typeof hash !== "string") return false;
  const trimmed = hash.trim();
  const match = BCRYPT_HASH_RE.exec(trimmed);
  if (!match) return false;
  const cost = Number(match[1]);
  return Number.isInteger(cost) && cost >= MIN_BCRYPT_COST && cost <= 15;
}

export function getAdminAuthConfig(env: NodeJS.ProcessEnv = process.env): AdminAuthConfig {
  const isProduction = env.NODE_ENV === "production";
  const hash = (env.ADMIN_PASSWORD_HASH ?? "").trim();
  const plain = env.ADMIN_PASSWORD ?? "";

  if (hash) {
    if (!isValidAdminPasswordHash(hash)) {
      return { mode: "invalid", hash: "", plain: "", isProduction };
    }
    return { mode: "hash", hash, plain: "", isProduction };
  }

  // Production never accepts a plain-text password, even a strong one.
  if (isProduction) {
    return { mode: "unconfigured", hash: "", plain: "", isProduction };
  }

  if (plain) {
    if (!isStrongPassword(plain)) {
      return { mode: "invalid", hash: "", plain: "", isProduction };
    }
    return { mode: "plain-dev", hash: "", plain, isProduction };
  }

  return { mode: "unconfigured", hash: "", plain: "", isProduction };
}

/**
 * Fails fast at startup when the admin credentials are not configured safely.
 * Production: ADMIN_PASSWORD_HASH must exist and be a valid bcrypt hash (cost >= 12).
 * Development: either a valid hash or a strong plain-text password is accepted.
 */
export function assertAdminAuthConfigured(env: NodeJS.ProcessEnv = process.env): void {
  const config = getAdminAuthConfig(env);

  if (config.isProduction && config.mode !== "hash") {
    throw new Error(
      "Invalid admin configuration: ADMIN_PASSWORD_HASH must be a valid bcrypt hash (cost >= 12) in production. " +
        "Plain-text ADMIN_PASSWORD is not allowed in production. Generate a hash with: cd backend && pnpm admin:hash",
    );
  }

  if (!config.isProduction && config.mode === "invalid") {
    throw new Error(
      "Invalid admin configuration: ADMIN_PASSWORD_HASH is not a valid bcrypt hash (cost >= 12), " +
        "and ADMIN_PASSWORD does not meet the strong password policy (min 12 chars, upper, lower, digit, symbol).",
    );
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

export async function verifyAdminPassword(
  password: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (typeof password !== "string" || password.length === 0) return false;
  const config = getAdminAuthConfig(env);
  if (config.mode === "hash") {
    try {
      return await bcrypt.compare(password, config.hash);
    } catch {
      return false;
    }
  }
  if (config.mode === "plain-dev") {
    return timingSafeStringEqual(password, config.plain);
  }
  return false;
}

export async function hashAdminPassword(password: string): Promise<string> {
  if (!isStrongPassword(password)) {
    throw new Error(
      "Weak admin password: use at least 12 characters with upper case, lower case, a digit and a symbol.",
    );
  }
  return bcrypt.hash(password, MIN_BCRYPT_COST);
}
