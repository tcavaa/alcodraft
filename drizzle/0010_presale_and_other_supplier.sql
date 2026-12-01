ALTER TYPE "app"."finance_entry_kind" ADD VALUE 'transfer';--> statement-breakpoint
ALTER TYPE "app"."user_role" ADD VALUE 'presale';--> statement-breakpoint
CREATE TABLE "app"."user_customers" (
	"user_id" integer NOT NULL,
	"customer_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_customers_user_id_customer_id_pk" PRIMARY KEY("user_id","customer_id")
);
--> statement-breakpoint
ALTER TABLE "app"."user_customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."customers" ADD COLUMN "created_by_id" integer;--> statement-breakpoint
ALTER TABLE "app"."finance_accounts" ADD COLUMN "owner_user_id" integer;--> statement-breakpoint
ALTER TABLE "app"."user_customers" ADD CONSTRAINT "user_customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_customers_customer_id_index" ON "app"."user_customers" USING btree ("customer_id");--> statement-breakpoint
ALTER TABLE "app"."customers" ADD CONSTRAINT "customers_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."finance_accounts" ADD CONSTRAINT "finance_accounts_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_accounts_one_per_owner" ON "app"."finance_accounts" USING btree ("store_id","owner_user_id") WHERE "app"."finance_accounts"."owner_user_id" is not null;--> statement-breakpoint
ALTER TABLE "app"."user_customers" ADD CONSTRAINT "user_customers_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "app"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- „სხვა მომწოდებელი“ in every store: one-off purchases; its receipt form lists every product.
INSERT INTO "app"."suppliers" ("store_id", "name", "is_returns")
SELECT s."id", 'სხვა მომწოდებელი', true FROM "app"."stores" s
WHERE NOT EXISTS (SELECT 1 FROM "app"."suppliers" x WHERE x."store_id" = s."id" AND x."name" = 'სხვა მომწოდებელი');
--> statement-breakpoint
-- Same lockdown as 0001 for the new table (Supabase Data API roles never see app tables).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "app"."user_customers" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "app"."user_customers" FROM authenticated;
  END IF;
END $$;
