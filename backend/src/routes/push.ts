import { Router } from "express";
import { db } from "../db";
import { pushSubscriptionsTable } from "../db/schema/pushSubscriptions.js";
import { and, eq, isNull, or } from "drizzle-orm";
import { vapidPublicKey } from "../lib/webpush.js";
import { requireAdmin, requireCustomer } from "../middleware/auth.js";

const router = Router();

const MAX_ENDPOINT_LENGTH = 2048;
const MAX_KEY_LENGTH = 255;

// ————————————————————————————————————————————————————
// GET /api/push/vapid-key
// يُعيد المفتاح العام VAPID للـ frontend ليُنشئ الاشتراك
// ————————————————————————————————————————————————————
router.get("/push/vapid-key", (_req: any, res: any) => {
  if (!vapidPublicKey) {
    return res.status(503).json({ error: "Web Push غير مفعّل على هذا الخادم" });
  }
  return res.json({ publicKey: vapidPublicKey });
});

// ————————————————————————————————————————————————————
// POST /api/push/subscribe
// يُسجّل اشتراك Push للمستخدم الحالي (زبون أو أدمن)
// ————————————————————————————————————————————————————
router.post("/push/subscribe", async (req: any, res: any) => {
  const customerId: number | null = req.user?.customerId ?? null;
  const isAdmin: boolean = req.user?.isAdmin ?? false;

  if (!customerId && !isAdmin) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }

  const { endpoint, keys } = req.body ?? {};
  const isValidStrings =
    typeof endpoint === "string" &&
    endpoint.length > 0 &&
    endpoint.length <= MAX_ENDPOINT_LENGTH &&
    typeof keys?.p256dh === "string" &&
    keys.p256dh.length > 0 &&
    keys.p256dh.length <= MAX_KEY_LENGTH &&
    typeof keys?.auth === "string" &&
    keys.auth.length > 0 &&
    keys.auth.length <= MAX_KEY_LENGTH;

  if (!isValidStrings) {
    return res.status(400).json({ error: "بيانات الاشتراك غير مكتملة" });
  }

  try {
    // لا يُسمح بخطف اشتراك يملكه زبون آخر: التحديث مسموح فقط لصاحب الاشتراك أو لاشتراك أدمن (customer_id = null)
    const setWhere = customerId
      ? or(eq(pushSubscriptionsTable.customerId, customerId), isNull(pushSubscriptionsTable.customerId))
      : isNull(pushSubscriptionsTable.customerId);

    await db
      .insert(pushSubscriptionsTable)
      .values({ endpoint, p256dh: keys.p256dh, auth: keys.auth, customerId })
      .onConflictDoUpdate({
        target: pushSubscriptionsTable.endpoint,
        set: { p256dh: keys.p256dh, auth: keys.auth, customerId },
        setWhere,
      });
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "فشل حفظ اشتراك Push");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ————————————————————————————————————————————————————
// DELETE /api/push/unsubscribe
// يحذف اشتراك الزبون الحالي فقط — لا يمكن حذف اشتراك زبون آخر بإرسال endpoint مختلف
// ————————————————————————————————————————————————————
router.delete("/push/unsubscribe", requireCustomer, async (req: any, res: any) => {
  const customerId = Number(req.user?.customerId);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  const { endpoint } = req.body ?? {};
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_LENGTH) {
    return res.status(400).json({ error: "endpoint مطلوب" });
  }

  try {
    await db
      .delete(pushSubscriptionsTable)
      .where(and(eq(pushSubscriptionsTable.endpoint, endpoint), eq(pushSubscriptionsTable.customerId, customerId)));
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "فشل حذف اشتراك Push");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ————————————————————————————————————————————————————
// DELETE /api/admin/push/unsubscribe
// مسار منفصل للإدارة فقط: يحذف أي اشتراك، مع إمكانية تحديد customerId
// ————————————————————————————————————————————————————
router.delete("/admin/push/unsubscribe", requireAdmin, async (req: any, res: any) => {
  const { endpoint, customerId } = req.body ?? {};
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_LENGTH) {
    return res.status(400).json({ error: "endpoint مطلوب" });
  }

  const conditions = [eq(pushSubscriptionsTable.endpoint, endpoint)];
  if (customerId !== undefined && customerId !== null) {
    const parsedCustomerId = Number(customerId);
    if (!Number.isInteger(parsedCustomerId) || parsedCustomerId <= 0) {
      return res.status(400).json({ error: "Invalid customerId" });
    }
    conditions.push(eq(pushSubscriptionsTable.customerId, parsedCustomerId));
  }

  try {
    const deleted = await db
      .delete(pushSubscriptionsTable)
      .where(and(...conditions))
      .returning({ id: pushSubscriptionsTable.id });
    return res.json({ ok: true, deletedCount: Array.isArray(deleted) ? deleted.length : 0 });
  } catch (err) {
    req.log.error({ err }, "فشل حذف اشتراك Push (إدارة)");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
