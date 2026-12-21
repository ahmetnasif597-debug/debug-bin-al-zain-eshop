import { Router } from "express";
import { db, customersTable, passwordResetTokensTable } from "../db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { signToken } from "../lib/jwt.js";
import { hashResetToken, ensurePasswordResetTable } from "../lib/passwordReset.js";
import { createSharedRateLimiter } from "../lib/rateLimitStore.js";

const router = Router();
const isProduction = process.env.NODE_ENV === "production";
const SYRIAN_PHONE_REGEX = /^09\d{8}$/;

// تكلفة bcrypt: 12 جولة salt — توازن جيد بين الأمان والأداء لتسجيل الدخول
const BCRYPT_SALT_ROUNDS = 12;

// يتحقق من كلمة المرور مقابل هاش bcrypt فقط (أي هاش لا يبدأ بـ $2 يُرفض)
function verifyPassword(password: string, storedHash: string): boolean {
  return storedHash.startsWith("$2") && bcrypt.compareSync(password, storedHash);
}

function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_SALT_ROUNDS);
}

// حدّ محاولات تسجيل الدخول الخاطئة فقط (8 محاولات فاشلة كل 15 دقيقة لكل IP)
// يخزن العدّاد في Upstash Redis عند ضبط UPSTASH_REDIS_REST_URL/TOKEN
const loginLimiter = createSharedRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  prefix: "customer-login",
  skipSuccessfulRequests: true,
  message: { error: "محاولات دخول خاطئة كثيرة، الرجاء المحاولة بعد 15 دقيقة" },
});

function normalizePhone(phone: string): string {
  return phone.replace(/\s+/g, "").trim();
}

function setAuthCookie(res: any, customerId: number, customerName: string): void {
  const token = signToken({ customerId, customerName });
  res.cookie("token", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post("/auth/register", async (req: any, res: any) => {
  try {
    const { fullName, phone, password } = req.body;
    if (!fullName || !phone || !password) {
      return res.status(400).json({ error: "جميع الحقول مطلوبة" });
    }
    const normalizedPhone = normalizePhone(phone);
    if (!SYRIAN_PHONE_REGEX.test(normalizedPhone)) {
      return res.status(400).json({ error: "رقم الهاتف يجب أن يكون رقماً سورياً صحيحاً (يبدأ بـ 09 ويتكون من 10 أرقام)" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" });
    }
    const existing = await db.select().from(customersTable).where(eq(customersTable.phone, normalizedPhone)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: "رقم الهاتف مستخدم مسبقاً" });
    }
    const passwordHash = hashPassword(password);
    const [customer] = await db.insert(customersTable).values({ fullName, phone: normalizedPhone, passwordHash }).returning();
    setAuthCookie(res, customer.id, customer.fullName);
    return res.status(201).json({
      id: customer.id,
      fullName: customer.fullName,
      phone: customer.phone,
      createdAt: customer.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Registration failed");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/auth/login", loginLimiter, async (req: any, res: any) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ error: "رقم الهاتف وكلمة المرور مطلوبان" });
    }
    const normalizedPhone = normalizePhone(phone);
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.phone, normalizedPhone)).limit(1);
    if (!customer) {
      return res.status(401).json({ error: "رقم الهاتف أو كلمة المرور غير صحيحة" });
    }

    if (!verifyPassword(password, customer.passwordHash)) {
      return res.status(401).json({ error: "رقم الهاتف أو كلمة المرور غير صحيحة" });
    }
    if (!customer.isActive) {
      return res.status(403).json({ error: "تم تعطيل هذا الحساب. يرجى التواصل مع الإدارة." });
    }
    setAuthCookie(res, customer.id, customer.fullName);
    return res.json({
      id: customer.id,
      fullName: customer.fullName,
      phone: customer.phone,
      createdAt: customer.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Login failed");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// طلب استعادة كلمة المرور: رد عام دائماً حتى لا يُستدل على وجود الرقم من عدمه
router.post("/auth/forgot-password", async (req: any, res: any) => {
  const phone = typeof req.body?.phone === "string" ? normalizePhone(req.body.phone) : "";
  if (!SYRIAN_PHONE_REGEX.test(phone)) {
    return res.status(400).json({ error: "أدخل رقماً سورياً صحيحاً (يبدأ بـ 09 ويتكون من 10 أرقام)" });
  }
  try {
    const [customer] = await db
      .select({ id: customersTable.id })
      .from(customersTable)
      .where(eq(customersTable.phone, phone))
      .limit(1);
    if (customer) {
      req.log.info({ customerId: customer.id }, "Password reset requested");
    }
  } catch (err) {
    req.log.error({ err }, "Forgot password failed");
  }
  return res.json({
    ok: true,
    message: "إذا كان الرقم مسجلاً لدينا، تواصل معنا عبر واتساب لتأكيد هويتك وسنرسل لك رابط إعادة تعيين كلمة المرور.",
  });
});

// إعادة تعيين كلمة المرور برمز لمرة واحدة صالح 30 دقيقة
router.post("/auth/reset-password", async (req: any, res: any) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  const invalidMsg = "رابط إعادة التعيين غير صالح أو منتهي الصلاحية";
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ error: invalidMsg });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" });
  }
  try {
    await ensurePasswordResetTable();
    const tokenHash = hashResetToken(token);
    const [row] = await db
      .select()
      .from(passwordResetTokensTable)
      .where(eq(passwordResetTokensTable.tokenHash, tokenHash))
      .limit(1);
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      return res.status(400).json({ error: invalidMsg });
    }
    const [customer] = await db
      .select()
      .from(customersTable)
      .where(eq(customersTable.id, row.customerId))
      .limit(1);
    if (!customer || !customer.isActive) {
      return res.status(400).json({ error: invalidMsg });
    }
    await db
      .update(customersTable)
      .set({ passwordHash: hashPassword(newPassword) })
      .where(eq(customersTable.id, customer.id));
    // الرمز لمرة واحدة: حذف كل رموز هذا الزبون
    await db.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.customerId, customer.id));
    res.clearCookie("token");
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Reset password failed");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/auth/logout", (req: any, res: any) => {
  res.clearCookie("token");
  return res.json({ authenticated: false });
});

router.get("/auth/me", async (req: any, res: any) => {
  if (req.user?.isAdmin) {
    return res.json({
      id: req.user.id || 0,
      fullName: req.user.fullName || "المسؤول",
      isAdmin: true,
    });
  }

  if (!req.user?.customerId) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  try {
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, req.user.customerId)).limit(1);
    if (!customer) {
      res.clearCookie("token");
      return res.status(401).json({ error: "غير مسجل الدخول" });
    }
    if (!customer.isActive) {
      res.clearCookie("token");
      return res.status(403).json({ error: "تم تعطيل هذا الحساب" });
    }
    return res.json({
      id: customer.id,
      fullName: customer.fullName,
      phone: customer.phone,
      createdAt: customer.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Auth_me failed");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.patch("/auth/profile", async (req: any, res: any) => {
  if (!req.user?.customerId) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  try {
    const { fullName, phone, currentPassword, newPassword } = req.body;
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, req.user.customerId)).limit(1);
    if (!customer) {
      return res.status(401).json({ error: "غير مسجل الدخول" });
    }

    const updates: Partial<{ fullName: string; phone: string; passwordHash: string }> = {};

    if (fullName && fullName.trim()) {
      updates.fullName = fullName.trim();
    }
    if (phone && phone.trim()) {
      const normalizedNewPhone = normalizePhone(phone);
      if (!SYRIAN_PHONE_REGEX.test(normalizedNewPhone)) {
        return res.status(400).json({ error: "رقم الهاتف يجب أن يكون رقماً سورياً صحيحاً (يبدأ بـ 09 ويتكون من 10 أرقام)" });
      }
      updates.phone = normalizedNewPhone;
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: "يجب إدخال كلمة المرور الحالية" });
      }
      if (!verifyPassword(currentPassword, customer.passwordHash)) {
        return res.status(400).json({ error: "كلمة المرور الحالية غير صحيحة" });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" });
      }
      updates.passwordHash = hashPassword(newPassword);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "لم يتم تقديم أي تغييرات" });
    }

    const [updated] = await db.update(customersTable).set(updates).where(eq(customersTable.id, customer.id)).returning();
    if (updates.fullName) {
      setAuthCookie(res, updated.id, updated.fullName);
    }
    return res.json({
      id: updated.id,
      fullName: updated.fullName,
      phone: updated.phone,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Profile update failed");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

export default router;
