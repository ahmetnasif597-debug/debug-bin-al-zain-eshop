-- Saved delivery addresses per customer account.
-- Idempotent by design: no DROP, DELETE, TRUNCATE, or RENAME.

CREATE TABLE IF NOT EXISTS "customer_addresses" (
	"id" text PRIMARY KEY NOT NULL,
	"customer_id" integer NOT NULL,
	"label" text NOT NULL,
	"details" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customer_addresses_customer_id_idx" ON "customer_addresses" ("customer_id");
