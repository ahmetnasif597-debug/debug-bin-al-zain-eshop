import { pgTable, text, integer, doublePrecision, timestamp, index } from "drizzle-orm/pg-core";

// عناوين التوصيل المحفوظة لكل عميل — تُربط بحساب العميل لا بالجهاز
export const customerAddressesTable = pgTable(
  "customer_addresses",
  {
    id: text("id").primaryKey(),
    customerId: integer("customer_id").notNull(),
    label: text("label").notNull(),
    details: text("details").notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("customer_addresses_customer_id_idx").on(table.customerId)],
);

export type CustomerAddress = typeof customerAddressesTable.$inferSelect;
