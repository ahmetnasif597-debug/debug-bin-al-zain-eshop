import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ORDER_ITEMS,
  OrderValidationError,
  priceOrderItems,
  type PricingProduct,
} from "../src/lib/orderPricing.js";

const simpleProduct: PricingProduct = {
  id: 1,
  nameAr: "منتج تجريبي",
  price: "100.00",
  inStock: true,
  soldByWeight: false,
};

const weightProduct: PricingProduct = {
  id: 2,
  nameAr: "منتج بالوزن",
  price: "200.00",
  inStock: true,
  soldByWeight: true,
  availableWeights: [250, 500],
  allowCustomWeight: false,
};

const customWeightProduct: PricingProduct = {
  id: 3,
  nameAr: "منتج بوزن مخصص",
  price: "200.00",
  inStock: true,
  soldByWeight: true,
  availableWeights: [],
  allowCustomWeight: true,
};

const outOfStockProduct: PricingProduct = {
  ...simpleProduct,
  id: 4,
  nameAr: "غير متوفر",
  inStock: false,
};

function expectCode(fn: () => unknown, code: string) {
  assert.throws(fn, (err: unknown) => {
    assert.ok(err instanceof OrderValidationError);
    assert.equal(err.code, code);
    return true;
  });
}

test("tampered price / lineTotal / totalPrice from the client are ignored", () => {
  const priced = priceOrderItems(
    [
      {
        productId: 1,
        quantity: 2,
        nameAr: "اسم مزيف",
        price: 1,
        lineTotal: 1,
        totalPrice: 1,
      } as any,
    ],
    [simpleProduct],
  );

  assert.equal(priced.items.length, 1);
  assert.equal(priced.items[0].nameAr, simpleProduct.nameAr);
  assert.equal(priced.items[0].price, 100);
  assert.equal(priced.items[0].quantity, 2);
  assert.equal(priced.items[0].lineTotal, 200);
  assert.equal(priced.totalPrice, 200);
});

test("totalPrice is recomputed from database prices even if the client sends a lower total", () => {
  const priced = priceOrderItems(
    [
      { productId: 1, quantity: 1, price: 0, lineTotal: 0 },
      { productId: 2, quantity: 3, selectedWeight: 250, price: 0, lineTotal: 0 },
    ] as any,
    [simpleProduct, weightProduct],
  );

  // 100 + (250/1000 * 200 = 50) * 3 = 250
  assert.equal(priced.items[0].lineTotal, 100);
  assert.equal(priced.items[1].price, 50);
  assert.equal(priced.items[1].lineTotal, 150);
  assert.equal(priced.totalPrice, 250);
});

test("weighted products use allowed weights and custom weight only when permitted", () => {
  const allowed = priceOrderItems([{ productId: 2, quantity: 1, selectedWeight: 500 }], [weightProduct]);
  assert.equal(allowed.items[0].selectedWeight, 500);
  assert.equal(allowed.items[0].price, 100);

  expectCode(
    () => priceOrderItems([{ productId: 2, quantity: 1, selectedWeight: 750 }], [weightProduct]),
    "WEIGHT_NOT_ALLOWED",
  );
  expectCode(
    () => priceOrderItems([{ productId: 2, quantity: 1 }], [weightProduct]),
    "INVALID_WEIGHT",
  );

  const custom = priceOrderItems([{ productId: 3, quantity: 2, selectedWeight: 750 }], [customWeightProduct]);
  assert.equal(custom.items[0].price, 150);
  assert.equal(custom.items[0].lineTotal, 300);

  expectCode(
    () => priceOrderItems([{ productId: 3, quantity: 1, selectedWeight: 20000 }], [customWeightProduct]),
    "INVALID_WEIGHT",
  );
});

test("weight is rejected for products not sold by weight", () => {
  expectCode(
    () => priceOrderItems([{ productId: 1, quantity: 1, selectedWeight: 500 }], [simpleProduct]),
    "WEIGHT_NOT_ALLOWED",
  );
});

test("quantities must be positive whole numbers within limits", () => {
  expectCode(() => priceOrderItems([{ productId: 1, quantity: 0 }], [simpleProduct]), "INVALID_QUANTITY");
  expectCode(() => priceOrderItems([{ productId: 1, quantity: -2 }], [simpleProduct]), "INVALID_QUANTITY");
  expectCode(() => priceOrderItems([{ productId: 1, quantity: 1.5 }], [simpleProduct]), "INVALID_QUANTITY");
  expectCode(() => priceOrderItems([{ productId: 1, quantity: 1001 }], [simpleProduct]), "INVALID_QUANTITY");

  // Total quantity across items is capped.
  const many = Array.from({ length: 6 }, () => ({ productId: 1, quantity: 1000 }));
  expectCode(() => priceOrderItems(many, [simpleProduct]), "TOO_MANY_QUANTITIES");
});

test("order item count is bounded", () => {
  const tooMany = Array.from({ length: MAX_ORDER_ITEMS + 1 }, () => ({ productId: 1, quantity: 1 }));
  expectCode(() => priceOrderItems(tooMany, [simpleProduct]), "TOO_MANY_ITEMS");
  expectCode(() => priceOrderItems([], [simpleProduct]), "INVALID_ITEMS");
});

test("unknown or out-of-stock products are rejected", () => {
  expectCode(() => priceOrderItems([{ productId: 999, quantity: 1 }], [simpleProduct]), "PRODUCT_NOT_FOUND");
  expectCode(() => priceOrderItems([{ productId: 4, quantity: 1 }], [outOfStockProduct]), "PRODUCT_OUT_OF_STOCK");
  expectCode(() => priceOrderItems([{ productId: 0, quantity: 1 }], [simpleProduct]), "INVALID_PRODUCT");
});

test("fractional prices are rounded to two decimals on the server", () => {
  const priced = priceOrderItems(
    [{ productId: 3, quantity: 3, selectedWeight: 333 }],
    [{ ...customWeightProduct, price: "10.05" }],
  );
  // 333/1000 * 10.05 = 3.34665 -> 3.35 ; 3.34665*3 = 10.03995 -> 10.04
  assert.equal(priced.items[0].price, 3.35);
  assert.equal(priced.items[0].lineTotal, 10.04);
  assert.equal(priced.totalPrice, 10.04);
});
