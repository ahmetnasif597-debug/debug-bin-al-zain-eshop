export interface PushActor {
  customerId?: number | null;
  isAdmin?: boolean | null;
}

/**
 * A push subscription can be removed by its owner (customerId on the row)
 * or by an admin. Anonymous users never match.
 */
export function canManagePushSubscription(
  actor: PushActor | null | undefined,
  subscriptionCustomerId: number | null | undefined,
): boolean {
  if (!actor) return false;
  if (actor.isAdmin) return true;
  const actorCustomerId = actor.customerId;
  return (
    typeof actorCustomerId === "number" &&
    actorCustomerId > 0 &&
    typeof subscriptionCustomerId === "number" &&
    subscriptionCustomerId === actorCustomerId
  );
}

/**
 * Scope used by DELETE /api/push/unsubscribe: always the current customer only.
 * Returns null when the actor is not a signed-in customer.
 */
export function getCustomerUnsubscribeScope(
  actor: PushActor | null | undefined,
): { customerId: number } | null {
  const customerId = actor?.customerId;
  if (typeof customerId === "number" && Number.isInteger(customerId) && customerId > 0) {
    return { customerId };
  }
  return null;
}
