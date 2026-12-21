import test from "node:test";
import assert from "node:assert/strict";
import { canManagePushSubscription, getCustomerUnsubscribeScope } from "../src/lib/pushScope.js";

// Two test-only customers.
const customerA = { customerId: 101, isAdmin: false };
const customerB = { customerId: 202, isAdmin: false };
const admin = { isAdmin: true };

test("a customer can only manage their own push subscription", () => {
  assert.equal(canManagePushSubscription(customerA, 101), true);
  assert.equal(canManagePushSubscription(customerA, 202), false);
  assert.equal(canManagePushSubscription(customerB, 101), false);
  assert.equal(canManagePushSubscription(customerB, 202), true);
  assert.equal(canManagePushSubscription(customerA, null), false);
});

test("admin can manage any push subscription, anonymous users none", () => {
  assert.equal(canManagePushSubscription(admin, 101), true);
  assert.equal(canManagePushSubscription(admin, null), true);
  assert.equal(canManagePushSubscription(null, 101), false);
  assert.equal(canManagePushSubscription(undefined, 101), false);
  assert.equal(canManagePushSubscription({}, 101), false);
});

test("unsubscribe scope is always the current customer id", () => {
  assert.deepEqual(getCustomerUnsubscribeScope(customerA), { customerId: 101 });
  assert.deepEqual(getCustomerUnsubscribeScope(customerB), { customerId: 202 });
  // Admin / anonymous without customerId cannot use the customer route scope.
  assert.equal(getCustomerUnsubscribeScope(admin), null);
  assert.equal(getCustomerUnsubscribeScope(null), null);
});
