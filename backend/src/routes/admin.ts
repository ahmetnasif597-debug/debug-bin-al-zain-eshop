import { Router } from "express";
import { db, productsTable, categoriesTable, ordersTable, customersTable, passwordResetTokensTable } from "../db";
import { eq, count } from "drizzle-orm";
import { AdminLoginBody } from "../schemas";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { signToken } from "../lib/jwt.js";
import { requireAdmin } from "../middleware/auth.js";
import { generateResetToken, ensurePasswordResetTable } from "../lib/passwordReset.js";

const router = Router();

const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH ?? "";
// كلمة مرور الإدارة تأتي من البيئة فقط — لا قيمة افتراضية في الكود
// (إخفاق مغلق: إن لم تُضبط أي منهما، فالدخول مرفوض دائماً)
const ADMIN_PASSWORD_PLAIN = process.env.ADMIN_PASSWORD ?? "";
const isProduction = process.env.NODE_ENV === "production";

// نفس تكلفة bcrypt المستخدمة في routes/auth.ts
const BCRYPT_SALT_ROUNDS = 12;

async function verifyAdminPassword(password: string): Promise<boolean> {
  if (ADMIN_PASSWORD_HASH) {
    return bcrypt.compare(password, ADMIN_PASSWORD_HASH);
  }
  return !!ADMIN_PASSWORD_PLAIN && password === ADMIN_PASSWORD_PLAIN;
}

// حدّ محاولات تسجيل الدخول الخاطئة فقط (تسجيل الدخول الناجح لا يُحتسب)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "عدد محاولات تسجيل الدخول الخاطئة تجاوز الحد المسموح، الرجاء المحاولة بعد 15 دقيقة" },
});

router.post("/admin/login", loginLimiter, async (req: any, res: any) => {
  try {
    const { password } = AdminLoginBody.parse(req.body);
    const valid = await verifyAdminPassword(password);
    if (!valid) {
      return res.status(401).json({ error: "كلمة المرور غير صحيحة" });
    }
    const token = signToken({ isAdmin: true });
    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return res.json({ authenticated: true });
  } catch (err) {
    req.log.error({ err }, "Admin login failed");
    return res.status(400).json({ error: "Bad request" });
  }
});

router.post("/admin/logout", (req: any, res: any) => {
  res.clearCookie("token");
  return res.json({ authenticated: false });
});

router.get("/admin/me", (req: any, res: any) => {
  if (req.user?.isAdmin) {
    return res.json({ authenticated: true });
  }
  return res.status(401).json({ authenticated: false });
});

router.get("/admin/stats", async (req: any, res: any) => {
  if (!req.user?.isAdmin) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const [{ total: totalProducts }] = await db.select({ total: count() }).from(productsTable);
    const [{ total: totalCategories }] = await db.select({ total: count() }).from(categoriesTable);
    const [{ total: totalOrders }] = await db.select({ total: count() }).from(ordersTable);
    const [{ total: pendingOrders }] = await db
      .select({ total: count() })
      .from(ordersTable)
      .where(eq(ordersTable.status, "pending"));
    const [{ total: outOfStockProducts }] = await db
      .select({ total: count() })
      .from(productsTable)
      .where(eq(productsTable.inStock, false));

    return res.json({
      totalProducts: Number(totalProducts),
      totalCategories: Number(totalCategories),
      totalOrders: Number(totalOrders),
      pendingOrders: Number(pendingOrders),
      outOfStockProducts: Number(outOfStockProducts),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get admin stats");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/customers", async (req: any, res: any) => {
  if (!req.user?.isAdmin) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const customers = await db
      .select({
        id: customersTable.id,
        fullName: customersTable.fullName,
        phone: customersTable.phone,
        email: customersTable.email,
        createdAt: customersTable.createdAt,
        isActive: customersTable.isActive,
      })
      .from(customersTable)
      .orderBy(customersTable.createdAt);
    return res.json(customers);
  } catch (err) {
    req.log.error({ err }, "Failed to list customers");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/admin/customers/:id/reset-password", async (req: any, res: any) => {
  if (!req.user?.isAdmin) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const { newPassword } = req.body;
  if (!newPassword || String(newPassword).trim().length < 4) {
    return res.status(400).json({ error: "Error! Password field cannot be empty." });
  }
  try {
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, id)).limit(1);
    if (!customer) return res.status(404).json({ error: "Customer not found" });
    const passwordHash = await bcrypt.hash(String(newPassword), BCRYPT_SALT_ROUNDS);
    await db.update(customersTable).set({ passwordHash }).where(eq(customersTable.id, id));
    return res.json({ ok: true, message: "Success! The password has been updated." });
  } catch (err) {
    req.log.error({ err }, "Failed to reset customer password");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// إنشاء رابط إعادة تعيين كلمة المرور (مرة واحدة، صالح 30 دقيقة) — يُرسله المسؤول للزبون عبر واتساب
router.post("/admin/customers/:id/reset-link", requireAdmin, async (req: any, res: any) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  try {
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, id)).limit(1);
    if (!customer) return res.status(404).json({ error: "Customer not found" });
    if (!customer.isActive) return res.status(400).json({ error: "حساب هذا الزبون معطل" });

    await ensurePasswordResetTable();
    const { token, tokenHash, expiresAt } = generateResetToken();
    // إبطال أي روابط سابقة للزبون ثم حفظ الهاش فقط
    await db.delete(passwordResetTokensTable).where(eq(passwordResetTokensTable.customerId, id));
    await db.insert(passwordResetTokensTable).values({ customerId: id, tokenHash, expiresAt });

    const origin = (process.env.PUBLIC_APP_URL ?? `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
    const link = `${origin}/#/reset-password?token=${token}`;
    return res.json({ link, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Failed to create password reset link");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/admin/customers/:id/toggle-active", async (req: any, res: any) => {
  if (!req.user?.isAdmin) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  try {
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, id)).limit(1);
    if (!customer) return res.status(404).json({ error: "Customer not found" });
    const newStatus = !customer.isActive;
    await db.update(customersTable).set({ isActive: newStatus }).where(eq(customersTable.id, id));
    return res.json({ ok: true, isActive: newStatus });
  } catch (err) {
    req.log.error({ err }, "Failed to toggle customer active status");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
