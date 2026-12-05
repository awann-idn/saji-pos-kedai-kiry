import { execRawSql } from './index.js';

export async function runMigrations(): Promise<void> {
  await execRawSql(`
    CREATE TABLE IF NOT EXISTS "user" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "email" text NOT NULL UNIQUE,
      "email_verified" boolean DEFAULT false NOT NULL,
      "image" text,
      "role" text DEFAULT 'kasir' NOT NULL,
      "pin" text,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "session" (
      "id" text PRIMARY KEY NOT NULL,
      "expires_at" timestamp NOT NULL,
      "token" text NOT NULL UNIQUE,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL,
      "ip_address" text,
      "user_agent" text,
      "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS "account" (
      "id" text PRIMARY KEY NOT NULL,
      "account_id" text NOT NULL,
      "provider_id" text NOT NULL,
      "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "access_token" text,
      "refresh_token" text,
      "id_token" text,
      "access_token_expires_at" timestamp,
      "refresh_token_expires_at" timestamp,
      "scope" text,
      "password" text,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "verification" (
      "id" text PRIMARY KEY NOT NULL,
      "identifier" text NOT NULL,
      "value" text NOT NULL,
      "expires_at" timestamp NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "settings" (
      "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
      "store_name" text DEFAULT 'Kedai Kiry' NOT NULL,
      "store_address" text DEFAULT 'Jl. Kopi Nusantara No. 12' NOT NULL,
      "store_phone" text DEFAULT '0812-3456-7890' NOT NULL,
      "tax_enabled" boolean DEFAULT true NOT NULL,
      "tax_rate" double precision DEFAULT 10 NOT NULL,
      "tax_apply_dine_in" boolean DEFAULT true NOT NULL,
      "tax_apply_take_away" boolean DEFAULT true NOT NULL,
      "service_charge_enabled" boolean DEFAULT true NOT NULL,
      "service_charge_rate" double precision DEFAULT 5 NOT NULL,
      "service_apply_dine_in" boolean DEFAULT true NOT NULL,
      "service_apply_take_away" boolean DEFAULT false NOT NULL,
      "points_per_amount" integer DEFAULT 10000 NOT NULL,
      "point_redeem_value" integer DEFAULT 500 NOT NULL,
      "kds_warn_minutes" integer DEFAULT 10 NOT NULL,
      "kds_critical_minutes" integer DEFAULT 15 NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "tables" (
      "id" text PRIMARY KEY NOT NULL,
      "number" integer NOT NULL UNIQUE,
      "name" text NOT NULL,
      "capacity" integer DEFAULT 4 NOT NULL,
      "area" text DEFAULT 'Indoor' NOT NULL,
      "status" text DEFAULT 'empty' NOT NULL,
      "active_order_id" text,
      "merged_with_table_id" text
    );

    CREATE TABLE IF NOT EXISTS "categories" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "slug" text NOT NULL UNIQUE,
      "icon" text DEFAULT 'utensils' NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "menu_items" (
      "id" text PRIMARY KEY NOT NULL,
      "category_id" text NOT NULL REFERENCES "categories"("id"),
      "name" text NOT NULL,
      "description" text DEFAULT '' NOT NULL,
      "price" integer NOT NULL,
      "is_available" boolean DEFAULT true NOT NULL,
      "prep_station" text DEFAULT 'kitchen' NOT NULL,
      "variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "ingredients" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "unit" text NOT NULL,
      "current_stock" double precision DEFAULT 0 NOT NULL,
      "min_stock" double precision DEFAULT 0 NOT NULL,
      "cost_per_unit" double precision DEFAULT 0 NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "recipes" (
      "id" text PRIMARY KEY NOT NULL,
      "menu_item_id" text NOT NULL REFERENCES "menu_items"("id") ON DELETE CASCADE,
      "ingredient_id" text NOT NULL REFERENCES "ingredients"("id") ON DELETE CASCADE,
      "quantity" double precision NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "stock_ledger" (
      "id" text PRIMARY KEY NOT NULL,
      "ingredient_id" text NOT NULL REFERENCES "ingredients"("id") ON DELETE CASCADE,
      "type" text NOT NULL,
      "quantity_change" double precision NOT NULL,
      "stock_before" double precision NOT NULL,
      "stock_after" double precision NOT NULL,
      "reference_id" text,
      "reason" text DEFAULT '' NOT NULL,
      "user_id" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "customers" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "phone" text NOT NULL UNIQUE,
      "points" integer DEFAULT 0 NOT NULL,
      "tier" text DEFAULT 'Regular' NOT NULL,
      "total_spent" integer DEFAULT 0 NOT NULL,
      "visit_count" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "shifts" (
      "id" text PRIMARY KEY NOT NULL,
      "cashier_id" text NOT NULL REFERENCES "user"("id"),
      "cashier_name" text NOT NULL,
      "opened_at" timestamp DEFAULT now() NOT NULL,
      "closed_at" timestamp,
      "opening_cash" integer DEFAULT 0 NOT NULL,
      "expected_cash" integer DEFAULT 0 NOT NULL,
      "actual_cash" integer,
      "cash_difference" integer,
      "total_sales" integer DEFAULT 0 NOT NULL,
      "status" text DEFAULT 'open' NOT NULL,
      "notes" text DEFAULT '' NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "orders" (
      "id" text PRIMARY KEY NOT NULL,
      "order_number" text NOT NULL UNIQUE,
      "order_type" text NOT NULL,
      "table_id" text,
      "table_name" text,
      "customer_name" text,
      "queue_number" text,
      "customer_id" text,
      "cashier_id" text NOT NULL,
      "shift_id" text,
      "kds_status" text DEFAULT 'pending' NOT NULL,
      "payment_status" text DEFAULT 'unpaid' NOT NULL,
      "subtotal" integer DEFAULT 0 NOT NULL,
      "discount_amount" integer DEFAULT 0 NOT NULL,
      "points_redeemed" integer DEFAULT 0 NOT NULL,
      "tax_amount" integer DEFAULT 0 NOT NULL,
      "service_charge_amount" integer DEFAULT 0 NOT NULL,
      "total_amount" integer DEFAULT 0 NOT NULL,
      "cogs_total" integer DEFAULT 0 NOT NULL,
      "notes" text DEFAULT '' NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL,
      "ready_at" timestamp,
      "paid_at" timestamp
    );

    CREATE TABLE IF NOT EXISTS "order_items" (
      "id" text PRIMARY KEY NOT NULL,
      "order_id" text NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
      "menu_item_id" text NOT NULL,
      "menu_name" text NOT NULL,
      "unit_price" integer NOT NULL,
      "unit_cogs" integer DEFAULT 0 NOT NULL,
      "quantity" integer NOT NULL,
      "variant" text DEFAULT '' NOT NULL,
      "notes" text DEFAULT '' NOT NULL,
      "status" text DEFAULT 'active' NOT NULL,
      "is_paid" boolean DEFAULT false NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "payments" (
      "id" text PRIMARY KEY NOT NULL,
      "order_id" text NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
      "shift_id" text,
      "method" text NOT NULL,
      "amount" integer NOT NULL,
      "cash_received" integer,
      "change_amount" integer DEFAULT 0 NOT NULL,
      "split_label" text DEFAULT 'Full' NOT NULL,
      "cashier_id" text NOT NULL,
      "paid_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "void_logs" (
      "id" text PRIMARY KEY NOT NULL,
      "order_id" text NOT NULL,
      "order_item_id" text,
      "void_type" text NOT NULL,
      "reason" text NOT NULL,
      "amount_voided" integer DEFAULT 0 NOT NULL,
      "requested_by" text NOT NULL,
      "approved_by" text NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
  `);
}
