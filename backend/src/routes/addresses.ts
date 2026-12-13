import { Router } from "express";
import { db, customerAddressesTable } from "../db";
import { and, eq, desc } from "drizzle-orm";

const router = Router();

const MAX_LABEL = 80;
const MAX_DETAILS = 300;

function toDto(row: any) {
  return {
    id: row.id,
    label: row.label,
    details: row.details,
    lat: typeof row.lat === "number" ? row.lat : null,
    lng: typeof row.lng === "number" ? row.lng : null,
  };
}

function parseBody(body: any) {
  const label = typeof body?.label === "string" ? body.label.trim() : "";
  const details = typeof body?.details === "string" ? body.details.trim() : "";
  if (!label || !details) return { error: "اسم العنوان وتفاصيله مطلوبان" as const };
  if (label.length > MAX_LABEL || details.length > MAX_DETAILS) {
    return { error: "العنوان طويل جداً" as const };
  }
  const lat = typeof body?.lat === "number" && Number.isFinite(body.lat) ? body.lat : null;
  const lng = typeof body?.lng === "number" && Number.isFinite(body.lng) ? body.lng : null;
  return { label, details, lat, lng };
}

// عناوين العميل المسجّل فقط
router.get("/addresses", async (req: any, res: any) => {
  if (!req.user?.customerId) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  try {
    const rows = await db
      .select()
      .from(customerAddressesTable)
      .where(eq(customerAddressesTable.customerId, req.user.customerId))
      .orderBy(desc(customerAddressesTable.createdAt));
    return res.json(rows.map(toDto));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch addresses");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// حفظ عنوان (إضافة أو تحديث) في حساب العميل
router.put("/addresses/:id", async (req: any, res: any) => {
  if (!req.user?.customerId) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  const id = String(req.params.id || "").trim();
  if (!id || id.length > 80) {
    return res.status(400).json({ error: "معرّف العنوان غير صالح" });
  }
  const parsed = parseBody(req.body);
  if ("error" in parsed) {
    return res.status(400).json({ error: parsed.error });
  }
  const customerId = req.user.customerId;
  try {
    const [existing] = await db
      .select()
      .from(customerAddressesTable)
      .where(eq(customerAddressesTable.id, id))
      .limit(1);

    if (existing && existing.customerId !== customerId) {
      return res.status(403).json({ error: "هذا العنوان ليس لك" });
    }

    if (existing) {
      const [updated] = await db
        .update(customerAddressesTable)
        .set({ label: parsed.label, details: parsed.details, lat: parsed.lat, lng: parsed.lng })
        .where(and(eq(customerAddressesTable.id, id), eq(customerAddressesTable.customerId, customerId)))
        .returning();
      return res.json(toDto(updated));
    }

    const count = await db
      .select({ id: customerAddressesTable.id })
      .from(customerAddressesTable)
      .where(eq(customerAddressesTable.customerId, customerId));
    if (count.length >= 20) {
      return res.status(400).json({ error: "بلغت الحد الأعلى للعناوين المحفوظة" });
    }

    const [created] = await db
      .insert(customerAddressesTable)
      .values({ id, customerId, label: parsed.label, details: parsed.details, lat: parsed.lat, lng: parsed.lng })
      .returning();
    return res.status(201).json(toDto(created));
  } catch (err) {
    req.log.error({ err }, "Failed to save address");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.delete("/addresses/:id", async (req: any, res: any) => {
  if (!req.user?.customerId) {
    return res.status(401).json({ error: "غير مسجل الدخول" });
  }
  try {
    await db
      .delete(customerAddressesTable)
      .where(
        and(
          eq(customerAddressesTable.id, String(req.params.id || "")),
          eq(customerAddressesTable.customerId, req.user.customerId),
        ),
      );
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to delete address");
    return res.status(500).json({ error: "خطأ في الخادم" });
  }
});

export default router;
