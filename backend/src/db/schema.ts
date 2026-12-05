import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  jsonb,
} from 'drizzle-orm/pg-core';

// ========================
// 1. BETTER AUTH TABLES
// ========================
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: text('role').notNull().default('kasir'), // 'owner' | 'kasir' | 'dapur'
  pin: text('pin'), // 6-digit PIN untuk approval void (owner/supervisor)
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ========================
// 2. SYSTEM SETTINGS
// ========================
export const settings = pgTable('settings', {
  id: integer('id').primaryKey().default(1),
  storeName: text('store_name').notNull().default('Kedai Kiry'),
  storeAddress: text('store_address').notNull().default('Jl. Kopi Nusantara No. 12'),
  storePhone: text('store_phone').notNull().default('0812-3456-7890'),
  taxEnabled: boolean('tax_enabled').notNull().default(true),
  taxRate: doublePrecision('tax_rate').notNull().default(10),
  taxApplyDineIn: boolean('tax_apply_dine_in').notNull().default(true),
  taxApplyTakeAway: boolean('tax_apply_take_away').notNull().default(true),
  serviceChargeEnabled: boolean('service_charge_enabled').notNull().default(true),
  serviceChargeRate: doublePrecision('service_charge_rate').notNull().default(5),
  serviceApplyDineIn: boolean('service_apply_dine_in').notNull().default(true),
  serviceApplyTakeAway: boolean('service_apply_take_away').notNull().default(false),
  pointsPerAmount: integer('points_per_amount').notNull().default(10000),
  pointRedeemValue: integer('point_redeem_value').notNull().default(500),
  kdsWarnMinutes: integer('kds_warn_minutes').notNull().default(10),
  kdsCriticalMinutes: integer('kds_critical_minutes').notNull().default(15),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ========================
// 3. TABLES (DENAH MEJA)
// ========================
export const tables = pgTable('tables', {
  id: text('id').primaryKey(),
  number: integer('number').notNull().unique(),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull().default(4),
  area: text('area').notNull().default('Indoor'),
  status: text('status').notNull().default('empty'), // 'empty' | 'occupied' | 'waiting_payment'
  activeOrderId: text('active_order_id'),
  mergedWithTableId: text('merged_with_table_id'),
});

// ========================
// 4. MENU & CATEGORIES
// ========================
export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  icon: text('icon').notNull().default('utensils'),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const menuItems = pgTable('menu_items', {
  id: text('id').primaryKey(),
  categoryId: text('category_id')
    .notNull()
    .references(() => categories.id),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  price: integer('price').notNull(),
  isAvailable: boolean('is_available').notNull().default(true),
  prepStation: text('prep_station').notNull().default('kitchen'), // 'kitchen' | 'bar'
  variants: jsonb('variants').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ========================
// 5. INVENTORY & BOM
// ========================
export const ingredients = pgTable('ingredients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  unit: text('unit').notNull(), // 'g' | 'ml' | 'pcs'
  currentStock: doublePrecision('current_stock').notNull().default(0),
  minStock: doublePrecision('min_stock').notNull().default(0),
  costPerUnit: doublePrecision('cost_per_unit').notNull().default(0),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const recipes = pgTable('recipes', {
  id: text('id').primaryKey(),
  menuItemId: text('menu_item_id')
    .notNull()
    .references(() => menuItems.id, { onDelete: 'cascade' }),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id, { onDelete: 'cascade' }),
  quantity: doublePrecision('quantity').notNull(),
});

export const stockLedger = pgTable('stock_ledger', {
  id: text('id').primaryKey(),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'deduction' | 'restock' | 'opname' | 'void_restore'
  quantityChange: doublePrecision('quantity_change').notNull(),
  stockBefore: doublePrecision('stock_before').notNull(),
  stockAfter: doublePrecision('stock_after').notNull(),
  referenceId: text('reference_id'),
  reason: text('reason').notNull().default(''),
  userId: text('user_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ========================
// 6. CUSTOMERS & LOYALTY
// ========================
export const customers = pgTable('customers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  points: integer('points').notNull().default(0),
  tier: text('tier').notNull().default('Regular'), // 'Regular' | 'Silver' | 'Gold'
  totalSpent: integer('total_spent').notNull().default(0),
  visitCount: integer('visit_count').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ========================
// 7. SHIFTS (CLOSING KASIR)
// ========================
export const shifts = pgTable('shifts', {
  id: text('id').primaryKey(),
  cashierId: text('cashier_id')
    .notNull()
    .references(() => user.id),
  cashierName: text('cashier_name').notNull(),
  openedAt: timestamp('opened_at').notNull().defaultNow(),
  closedAt: timestamp('closed_at'),
  openingCash: integer('opening_cash').notNull().default(0),
  expectedCash: integer('expected_cash').notNull().default(0),
  actualCash: integer('actual_cash'),
  cashDifference: integer('cash_difference'),
  totalSales: integer('total_sales').notNull().default(0),
  status: text('status').notNull().default('open'), // 'open' | 'closed'
  notes: text('notes').notNull().default(''),
});

// ========================
// 8. ORDERS, ITEMS, PAYMENTS, VOID LOGS
// ========================
export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  orderType: text('order_type').notNull(), // 'dine_in' | 'take_away'
  tableId: text('table_id'),
  tableName: text('table_name'),
  customerName: text('customer_name'),
  queueNumber: text('queue_number'),
  customerId: text('customer_id'),
  cashierId: text('cashier_id').notNull(),
  shiftId: text('shift_id'),
  kdsStatus: text('kds_status').notNull().default('pending'), // 'pending' | 'preparing' | 'ready' | 'served'
  paymentStatus: text('payment_status').notNull().default('unpaid'), // 'unpaid' | 'partial' | 'paid' | 'void'
  subtotal: integer('subtotal').notNull().default(0),
  discountAmount: integer('discount_amount').notNull().default(0),
  pointsRedeemed: integer('points_redeemed').notNull().default(0),
  taxAmount: integer('tax_amount').notNull().default(0),
  serviceChargeAmount: integer('service_charge_amount').notNull().default(0),
  totalAmount: integer('total_amount').notNull().default(0),
  cogsTotal: integer('cogs_total').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  readyAt: timestamp('ready_at'),
  paidAt: timestamp('paid_at'),
});

export const orderItems = pgTable('order_items', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  menuItemId: text('menu_item_id').notNull(),
  menuName: text('menu_name').notNull(),
  unitPrice: integer('unit_price').notNull(),
  unitCogs: integer('unit_cogs').notNull().default(0),
  quantity: integer('quantity').notNull(),
  variant: text('variant').notNull().default(''),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('active'), // 'active' | 'void'
  isPaid: boolean('is_paid').notNull().default(false),
});

export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  shiftId: text('shift_id'),
  method: text('method').notNull(), // 'cash' | 'qris' | 'debit' | 'credit'
  amount: integer('amount').notNull(),
  cashReceived: integer('cash_received'),
  changeAmount: integer('change_amount').notNull().default(0),
  splitLabel: text('split_label').notNull().default('Full'),
  cashierId: text('cashier_id').notNull(),
  paidAt: timestamp('paid_at').notNull().defaultNow(),
});

export const voidLogs = pgTable('void_logs', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull(),
  orderItemId: text('order_item_id'),
  voidType: text('void_type').notNull(), // 'item' | 'order'
  reason: text('reason').notNull(),
  amountVoided: integer('amount_voided').notNull().default(0),
  requestedBy: text('requested_by').notNull(),
  approvedBy: text('approved_by').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
