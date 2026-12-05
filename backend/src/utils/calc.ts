import crypto from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { ingredients, recipes, settings, stockLedger } from '../db/schema.js';

export const uid = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

export async function getSystemSettings() {
  const db = getDb();
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return (
    row ?? {
      id: 1,
      storeName: 'Kedai Kiry',
      storeAddress: 'Jl. Kopi Nusantara No. 12',
      storePhone: '0812-3456-7890',
      taxEnabled: true,
      taxRate: 10,
      taxApplyDineIn: true,
      taxApplyTakeAway: true,
      serviceChargeEnabled: true,
      serviceChargeRate: 5,
      serviceApplyDineIn: true,
      serviceApplyTakeAway: false,
      pointsPerAmount: 10000,
      pointRedeemValue: 500,
      kdsWarnMinutes: 10,
      kdsCriticalMinutes: 15,
    }
  );
}

export function calculateOrderTotals(
  subtotal: number,
  discountAmount: number,
  orderType: 'dine_in' | 'take_away',
  cfg: Awaited<ReturnType<typeof getSystemSettings>>
) {
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const applyTax =
    cfg.taxEnabled && (orderType === 'dine_in' ? cfg.taxApplyDineIn : cfg.taxApplyTakeAway);
  const applyService =
    cfg.serviceChargeEnabled &&
    (orderType === 'dine_in' ? cfg.serviceApplyDineIn : cfg.serviceApplyTakeAway);

  const serviceChargeAmount = applyService
    ? Math.round((netSubtotal * cfg.serviceChargeRate) / 100)
    : 0;
  const taxAmount = applyTax ? Math.round((netSubtotal * cfg.taxRate) / 100) : 0;
  const totalAmount = netSubtotal + serviceChargeAmount + taxAmount;

  return { netSubtotal, serviceChargeAmount, taxAmount, totalAmount };
}

export async function calculateMenuCogsMap(menuIds: string[]): Promise<Record<string, number>> {
  if (menuIds.length === 0) return {};
  const db = getDb();
  const rows = await db
    .select({
      menuItemId: recipes.menuItemId,
      quantity: recipes.quantity,
      costPerUnit: ingredients.costPerUnit,
    })
    .from(recipes)
    .innerJoin(ingredients, eq(recipes.ingredientId, ingredients.id))
    .where(inArray(recipes.menuItemId, menuIds));

  const map: Record<string, number> = {};
  for (const r of rows) {
    map[r.menuItemId] = (map[r.menuItemId] || 0) + r.quantity * r.costPerUnit;
  }
  for (const k of Object.keys(map)) {
    map[k] = Math.round(map[k]);
  }
  return map;
}

export async function deductStockForOrderItems(
  items: Array<{ menuItemId: string; quantity: number }>,
  orderId: string,
  userId: string
): Promise<{ deductedCount: number; lowStockIngredients: string[] }> {
  const db = getDb();
  const menuIds = [...new Set(items.map((i) => i.menuItemId))];
  if (menuIds.length === 0) return { deductedCount: 0, lowStockIngredients: [] };

  const bomRows = await db
    .select()
    .from(recipes)
    .where(inArray(recipes.menuItemId, menuIds));

  const neededByIng: Record<string, number> = {};
  for (const item of items) {
    for (const bom of bomRows.filter((b) => b.menuItemId === item.menuItemId)) {
      neededByIng[bom.ingredientId] =
        (neededByIng[bom.ingredientId] || 0) + bom.quantity * item.quantity;
    }
  }

  const ingIds = Object.keys(neededByIng);
  if (ingIds.length === 0) return { deductedCount: 0, lowStockIngredients: [] };

  const ingRows = await db
    .select()
    .from(ingredients)
    .where(inArray(ingredients.id, ingIds));

  // Validasi ketat: stok tidak boleh minus
  for (const ing of ingRows) {
    const need = neededByIng[ing.id] || 0;
    if (ing.currentStock - need < 0) {
      throw new Error(
        `Stok "${ing.name}" tidak mencukupi (tersedia ${ing.currentStock} ${ing.unit}, butuh ${need} ${ing.unit})`
      );
    }
  }

  const lowStockIngredients: string[] = [];
  for (const ing of ingRows) {
    const need = neededByIng[ing.id] || 0;
    if (need <= 0) continue;
    const before = ing.currentStock;
    const after = Math.round((before - need) * 100) / 100;

    await db
      .update(ingredients)
      .set({ currentStock: after, updatedAt: new Date() })
      .where(eq(ingredients.id, ing.id));

    await db.insert(stockLedger).values({
      id: uid('sl'),
      ingredientId: ing.id,
      type: 'deduction',
      quantityChange: -need,
      stockBefore: before,
      stockAfter: after,
      referenceId: orderId,
      reason: `Pemakaian otomatis pesanan ${orderId}`,
      userId,
    });

    if (after <= ing.minStock) {
      lowStockIngredients.push(ing.name);
    }
  }

  return { deductedCount: ingRows.length, lowStockIngredients };
}

export function determineTier(totalSpent: number): 'Regular' | 'Silver' | 'Gold' {
  if (totalSpent >= 1000000) return 'Gold';
  if (totalSpent >= 400000) return 'Silver';
  return 'Regular';
}
