import { z } from "zod/v4";

export const MAX_ORDER_ITEMS = 50;
export const MAX_ORDER_ITEM_QUANTITY = 1000;

/**
 * Request body validation for POST /api/orders.
 * Client-sent price, lineTotal and totalPrice are optional and ignored:
 * the server recomputes them from database product prices.
 */
export const CreateOrderBody = z.object({
  customerName: z.string().max(100).nullish(),
  customerPhone: z.string().max(30).nullish(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        nameAr: z.string().max(200).optional(),
        // السعر والكمية المالية تأتي من الخادم فقط، لذلك نقبل أي شكل من العميل ونتجاهله
        price: z.unknown().optional(),
        quantity: z.coerce.number().int().positive().max(MAX_ORDER_ITEM_QUANTITY),
        selectedWeight: z.preprocess(
          (v) => (v === undefined || v === null || v === "" || v === 0 ? null : typeof v === "string" ? Number(v) : v),
          z.number().finite().positive().max(10000).nullable(),
        ),
        lineTotal: z.unknown().optional(),
      }),
    )
    .min(1)
    .max(MAX_ORDER_ITEMS),
  totalPrice: z.unknown().optional(),
  notes: z.string().max(500).nullish(),
});
