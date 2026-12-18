import { createHmac, randomBytes } from "crypto";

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
