import { Router } from "express";
import { db } from "../db/index.js";
import { ordersTable, pushSubscriptionsTable, productsTable } from "../db/schema/index.js";
import { eq, desc, gt, lt, isNull, inArray } from "drizzle-orm";
import { priceOrderItems, OrderValidationError } from "../lib/orderPricing.js";
import {
  GetOrderParams, ListOrdersQueryParams,
  UpdateOrderStatusBody, UpdateOrderStatusParams,
} from "../schemas/index.js";
import { CreateOrderBody } from "../lib/orderValidation.js";
import { sendPushToSubscriptions } from "../lib/webpush.js";
import { logger } from "../lib/logger.js";
import { requireAdmin } from "../middleware/auth.js";

const router = Router();

const STATUS_PUSH_TEXT: Record<string, string> = {
  pending: "طلبك قيد المراجعة",
  confirmed: "تم تأكيد طلبك ✅",
  processing: "طلبك جاري التجهيز الآن",
  delivering: "طلبك في الطريق إليك الآن 🚚",
  completed: "تم تسليم طلبك بنجاح ✅",
  cancelled: "تم إلغاء طلبك",
};

router.get("/admin/orders/new-since", requireAdmin, async (req: any, res: any) => {
  try {
    const since = req.query.since ? new Date(req.query.since as string) : new Date(0);
    if (isNaN(since.getTime())) return res.status(400).json({ error: "Invalid since" });
    const newOrders = await db.select({ id: ordersTable.id, customerName: ordersTable.customerName, createdAt: ordersTable.createdAt })
      .from(ordersTable).where(gt(ordersTable.createdAt, since)).orderBy(desc(ordersTable.createdAt)).limit(10);
    return res.json({ count: newOrders.length, orders: newOrders.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })) });
  } catch (err) { req.log.error({ err }, "new-since failed"); return res.status(500).json({ error: "Internal server error" }); }
});

router.get("/orders", requireAdmin, async (req: any, res: any) => {
  try {
    const params = ListOrdersQueryParams.parse({ status: req.query.status });
    const orders = await db.select().from(ordersTable)
      .where(params.status ? eq(ordersTable.status, params.status) : undefined)
      .orderBy(desc(ordersTable.createdAt));
    return res.json(orders.map((o) => ({ ...o, totalPrice: Number(o.totalPrice), createdAt: o.createdAt.toISOString() })));
  } catch (err) { req.log.error({ err }, "list orders failed"); return res.status(500).json({ error: "Internal server error" }); }
});

router.post("/orders", async (req: any, res: any) => {
  try {
    // المخطط يتحقق من أطوال الحقول والكميات وعدد العناصر. الأسعار المرسلة من المتصفح تُتجاهل.
    const body = CreateOrderBody.parse(req.body ?? {});

    const productIds = Array.from(new Set(body.items.map((item: any) => item.productId)));
    const products = await db
      .select({
        id: productsTable.id,
        nameAr: productsTable.nameAr,
        price: productsTable.price,
        inStock: productsTable.inStock,
        soldByWeight: productsTable.soldByWeight,
        availableWeights: productsTable.availableWeights,
        allowCustomWeight: productsTable.allowCustomWeight,
        availableFlavors: productsTable.availableFlavors,
      })
      .from(productsTable)
      .where(inArray(productsTable.id, productIds));

    let priced;
    try {
      priced = priceOrderItems(body.items as any, products as any);
    } catch (err) {
      if (err instanceof OrderValidationError) {
        req.log.warn({ code: err.code }, "Order rejected by server-side pricing");
        return res.status(400).json({ error: err.message, code: err.code });
      }
      throw err;
    }

    const [order] = await db.insert(ordersTable).values({
      customerId: req.user?.customerId ?? null,
      customerName: body.customerName ?? null,
      customerPhone: body.customerPhone ?? null,
      items: priced.items,
      totalPrice: String(priced.totalPrice),
      status: "pending",
      notes: body.notes ?? null,
    }).returning();

    // ملاحظة: لا يتم إنقاص المخزون تلقائياً عند إنشاء الطلب.
    // حالة التوفر (in_stock) تُدار يدوياً فقط من لوحة الإدارة.

    db.select().from(pushSubscriptionsTable).where(isNull(pushSubscriptionsTable.customerId))
      .then((adminSubs) => sendPushToSubscriptions(adminSubs, {
        title: "🛒 طلب جديد", body: `${body.customerName ?? "زبون"} — ${priced.totalPrice.toFixed(2)} ر.س`,
        url: "/admin/orders", tag: `new-order-${order.id}`, type: "admin_order",
      })).catch((err: unknown) => logger.warn({ err }, "Push failed"));

    return res.status(201).json({
      ...order, totalPrice: Number(order.totalPrice),
      createdAt: order.createdAt.toISOString(),
    });
  } catch (err: any) {
    if (err?.name === "ZodError") { req.log.warn({ err }, "Invalid order"); return res.status(400).json({ error: "Invalid order data", details: err.issues }); }
    req.log.error({ err }, "Create order failed"); return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orders/:id", requireAdmin, async (req: any, res: any) => {
  try {
    const { id } = GetOrderParams.parse({ id: Number(req.params.id) });
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
    if (!order) return res.status(404).json({ error: "Order not found" });
    return res.json({ ...order, totalPrice: Number(order.totalPrice), createdAt: order.createdAt.toISOString() });
  } catch (err) { req.log.error({ err }, "Get order failed"); return res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/orders/:id", requireAdmin, async (req: any, res: any) => {
  try {
    const { id } = UpdateOrderStatusParams.parse({ id: Number(req.params.id) });
    const body = UpdateOrderStatusBody.parse(req.body);
    const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
    if (!existing) return res.status(404).json({ error: "Order not found" });
    const [order] = await db.update(ordersTable).set(body).where(eq(ordersTable.id, id)).returning();
    if (body.status && body.status !== existing.status && existing.customerId) {
      const pushText = STATUS_PUSH_TEXT[body.status] ?? `حالة طلبك: ${body.status}`;
      db.select().from(pushSubscriptionsTable).where(eq(pushSubscriptionsTable.customerId, existing.customerId))
        .then((subs) => sendPushToSubscriptions(subs, { title: "تحديث طلبك 📦", body: `${pushText} (طلب #${id})`, url: "/profile", tag: `order-status-${id}` }))
        .catch((err: unknown) => logger.warn({ err }, "Push failed"));
    }
    return res.json({ ...order, totalPrice: Number(order.totalPrice), createdAt: order.createdAt.toISOString() });
  } catch (err) { req.log.error({ err }, "Update order failed"); return res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/orders/:id", requireAdmin, async (req: any, res: any) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "Order not found" });
    await db.delete(ordersTable).where(eq(ordersTable.id, id));
    return res.status(204).send();
  } catch (err) { req.log.error({ err }, "Delete order failed"); return res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/orders", requireAdmin, async (req: any, res: any) => {
  try {
    const beforeDateStr = req.query.before as string | undefined;
    if (!beforeDateStr) return res.status(400).json({ error: "Missing before" });
    const beforeDate = new Date(beforeDateStr);
    if (isNaN(beforeDate.getTime())) return res.status(400).json({ error: "Invalid before" });
    const deleted = await db.delete(ordersTable).where(lt(ordersTable.createdAt, beforeDate)).returning({ id: ordersTable.id });
    return res.json({ deletedCount: deleted.length });
  } catch (err) { req.log.error({ err }, "Bulk delete failed"); return res.status(500).json({ error: "Internal server error" }); }
});

export default router;
