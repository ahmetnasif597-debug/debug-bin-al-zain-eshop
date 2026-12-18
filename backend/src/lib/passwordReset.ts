import { createHmac, randomBytes } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "../db";

// ينشئ جدول الرموز تلقائياً أول مرة إذا لم يكن موجوداً في قاعدة الإنتاج
let tableReady: Promise<void> | null = null;
export function ensurePasswordResetTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
          "id" serial PRIMARY KEY NOT NULL,
          "customer_id" integer NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
          "token_hash" text NOT NULL UNIQUE,
          "expires_at" timestamp NOT NULL,
          "used_at" timestamp,
          "created_at" timestamp DEFAULT now() NOT NULL
        );
      `);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "password_reset_tokens_customer_id_idx" ON "password_reset_tokens" ("customer_id");
      `);
    })().catch((err) => {
      tableReady = null;
      throw err;
    });
  }
  return tableReady;
}

// مدة صلاحية رابط إعادة التعيين: 30 دقيقة
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

// يُخزَّن الرمز في القاعدة كهاش HMAC-SHA256 بمفتاح الخادم، لا كنص صريح.
export function hashResetToken(token: string): string {
  const secret = process.env.SESSION_SECRET ?? "";
  return createHmac("sha256", secret).update(token).digest("hex");
}

export function generateResetToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
  };
}
