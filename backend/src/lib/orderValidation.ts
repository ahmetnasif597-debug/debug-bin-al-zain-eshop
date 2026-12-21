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
        productId: z.number().int().positive(),
        nameAr: z.string().max(200).optional(),
        price: z.number().finite().optional(),
        quantity: z.number().int().positive().max(MAX_ORDER_ITEM_QUANTITY),
        selectedWeight: z.number().finite().positive().max(10000).nullish(),
        lineTotal: z.number().finite().optional(),
      }),
    )
    .min(1)
    .max(MAX_ORDER_ITEMS),
  totalPrice: z.number().finite().optional(),
  notes: z.string().max(500).nullish(),
});
