export const MAX_ORDER_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 1000;
export const MAX_TOTAL_QUANTITY = 5000;
export const MIN_WEIGHT_GRAMS = 1;
export const MAX_WEIGHT_GRAMS = 10000;

export interface PricingProduct {
  id: number;
  nameAr: string;
  price: string | number;
  inStock: boolean;
  soldByWeight: boolean;
  availableWeights?: number[] | null;
  allowCustomWeight?: boolean | null;
  availableFlavors?: string[] | null;
}

export interface RawOrderItemInput {
  productId: number;
  quantity: number;
  selectedWeight?: number | null;
  // Client-sent values below are ignored on purpose.
  nameAr?: string;
  price?: number;
  lineTotal?: number;
}

export interface PricedOrderItem {
  productId: number;
  nameAr: string;
  price: number;
  quantity: number;
  selectedWeight: number | null;
  lineTotal: number;
}

export interface PricedOrder {
  items: PricedOrderItem[];
  totalPrice: number;
}

export type OrderValidationCode =
  | "INVALID_ITEMS"
  | "TOO_MANY_ITEMS"
  | "INVALID_PRODUCT"
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_OUT_OF_STOCK"
  | "INVALID_QUANTITY"
  | "TOO_MANY_QUANTITIES"
  | "INVALID_WEIGHT"
  | "WEIGHT_NOT_ALLOWED"
  | "INVALID_PRODUCT_PRICE";

export class OrderValidationError extends Error {
  status = 400;
  code: OrderValidationCode;

  constructor(code: OrderValidationCode, message: string) {
    super(message);
    this.name = "OrderValidationError";
    this.code = code;
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Recomputes the order from database product data.
 * Client-sent price, lineTotal, totalPrice and nameAr are never trusted.
 */
export function priceOrderItems(
  rawItems: RawOrderItemInput[],
  products: PricingProduct[],
): PricedOrder {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new OrderValidationError("INVALID_ITEMS", "Order must contain at least one item");
  }
  if (rawItems.length > MAX_ORDER_ITEMS) {
    throw new OrderValidationError("TOO_MANY_ITEMS", `Order cannot contain more than ${MAX_ORDER_ITEMS} items`);
  }

  const productMap = new Map<number, PricingProduct>();
  for (const product of products) {
    productMap.set(Number(product.id), product);
  }

  let totalQuantity = 0;
  const items: PricedOrderItem[] = [];

  for (const raw of rawItems) {
    const productId = Number(raw?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new OrderValidationError("INVALID_PRODUCT", "Invalid product id");
    }

    const quantity = raw?.quantity;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
      throw new OrderValidationError("INVALID_QUANTITY", "Quantity must be a positive whole number");
    }
    if (quantity > MAX_ITEM_QUANTITY) {
      throw new OrderValidationError("INVALID_QUANTITY", `Quantity cannot exceed ${MAX_ITEM_QUANTITY}`);
    }
    totalQuantity += quantity;
    if (totalQuantity > MAX_TOTAL_QUANTITY) {
      throw new OrderValidationError("TOO_MANY_QUANTITIES", `Total quantity cannot exceed ${MAX_TOTAL_QUANTITY}`);
    }

    const product = productMap.get(productId);
    if (!product) {
      throw new OrderValidationError("PRODUCT_NOT_FOUND", "Product not found");
    }
    if (!product.inStock) {
      throw new OrderValidationError("PRODUCT_OUT_OF_STOCK", `Product is out of stock: ${product.nameAr}`);
    }

    const basePrice = Number(product.price);
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      throw new OrderValidationError("INVALID_PRODUCT_PRICE", "Invalid product price");
    }

    let selectedWeight: number | null = null;
    let unitPrice: number;

    if (product.soldByWeight) {
      const weight = raw?.selectedWeight;
      if (typeof weight !== "number" || !Number.isFinite(weight) || weight < MIN_WEIGHT_GRAMS || weight > MAX_WEIGHT_GRAMS) {
        throw new OrderValidationError("INVALID_WEIGHT", "Invalid weight");
      }
      const allowedWeights = Array.isArray(product.availableWeights) ? product.availableWeights : [];
      const isAllowedWeight = allowedWeights.includes(weight);
      if (!isAllowedWeight && !product.allowCustomWeight) {
        throw new OrderValidationError("WEIGHT_NOT_ALLOWED", "Selected weight is not allowed for this product");
      }
      selectedWeight = weight;
      unitPrice = (weight / 1000) * basePrice;
    } else {
      if (raw?.selectedWeight !== undefined && raw?.selectedWeight !== null) {
        throw new OrderValidationError("WEIGHT_NOT_ALLOWED", "Weight is not allowed for this product");
      }
      unitPrice = basePrice;
    }

    const roundedUnitPrice = roundMoney(unitPrice);
    const lineTotal = roundMoney(unitPrice * quantity);

    items.push({
      productId,
      nameAr: product.nameAr,
      price: roundedUnitPrice,
      quantity,
      selectedWeight,
      lineTotal,
    });
  }

  const totalPrice = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  return { items, totalPrice };
}
