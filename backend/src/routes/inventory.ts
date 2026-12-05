import { Router } from 'express';
import { z } from 'zod';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { ingredients, recipes, stockLedger } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastEvent } from '../services/realtime.js';
import { invalidateCache } from '../utils/cache.js';
import { uid } from '../utils/calc.js';

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);

// 1. Daftar bahan baku + Low-Stock flag
inventoryRouter.get('/ingredients', async (_req, res) => {
  const db = getDb();
  const rows = await db.select().from(ingredients).orderBy(asc(ingredients.name));
  res.json({
    ingredients: rows.map((i) => ({
      ...i,
      isLowStock: i.currentStock <= i.minStock,
    })),
  });
});

// 2. Tambah bahan baku baru (Owner)
inventoryRouter.post('/ingredients', requireRole('owner'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    unit: z.string().min(1),
    currentStock: z.number().nonnegative(),
    minStock: z.number().nonnegative(),
    costPerUnit: z.number().nonnegative(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input bahan tidak valid' });
    return;
  }

  const db = getDb();
  const id = uid('ing');
  await db.insert(ingredients).values({ id, ...parsed.data });
  broadcastEvent('stock:updated', { ingredientId: id });
  res.status(201).json({ id, ...parsed.data });
});

// 2b. Edit harga/unit, batas minimum, atau nama bahan baku (Owner -> ikut update HPP)
inventoryRouter.patch('/ingredients/:id', requireRole('owner'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).optional(),
    unit: z.string().min(1).optional(),
    minStock: z.number().nonnegative().optional(),
    costPerUnit: z.number().nonnegative().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input edit bahan tidak valid' });
    return;
  }

  const ingId = String(req.params.id);
  const db = getDb();
  const [existing] = await db.select().from(ingredients).where(eq(ingredients.id, ingId));
  if (!existing) {
    res.status(404).json({ error: 'Bahan baku tidak ditemukan' });
    return;
  }

  await db
    .update(ingredients)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(ingredients.id, ingId));

  invalidateCache('pos_menu');
  broadcastEvent('stock:updated', { ingredientId: ingId });
  broadcastEvent('menu:updated', { ingredientId: ingId });
  res.json({ ok: true });
});

// 3. Restock bahan baku
inventoryRouter.post('/restock', requireRole('owner', 'dapur'), async (req, res) => {
  const schema = z.object({
    ingredientId: z.string().min(1),
    quantity: z.number().positive(),
    reason: z.string().optional().default('Pembelian / Restock'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input restock tidak valid' });
    return;
  }

  const db = getDb();
  const [ing] = await db
    .select()
    .from(ingredients)
    .where(eq(ingredients.id, parsed.data.ingredientId));
  if (!ing) {
    res.status(404).json({ error: 'Bahan baku tidak ditemukan' });
    return;
  }

  const before = ing.currentStock;
  const after = Math.round((before + parsed.data.quantity) * 100) / 100;

  await db
    .update(ingredients)
    .set({ currentStock: after, updatedAt: new Date() })
    .where(eq(ingredients.id, ing.id));

  await db.insert(stockLedger).values({
    id: uid('sl'),
    ingredientId: ing.id,
    type: 'restock',
    quantityChange: parsed.data.quantity,
    stockBefore: before,
    stockAfter: after,
    reason: parsed.data.reason,
    userId: req.authUser!.id,
  });

  broadcastEvent('stock:updated', { ingredientId: ing.id });
  res.json({ ok: true, currentStock: after });
});

// 4. Stock Opname (penyesuaian stok fisik vs sistem)
inventoryRouter.post('/opname', requireRole('owner', 'dapur'), async (req, res) => {
  const schema = z.object({
    ingredientId: z.string().min(1),
    actualStock: z.number().nonnegative(),
    reason: z.string().min(3, 'Catatan selisih wajib diisi (misal: rusak, tumpah, kadaluarsa)'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input opname tidak valid' });
    return;
  }

  const db = getDb();
  const [ing] = await db
    .select()
    .from(ingredients)
    .where(eq(ingredients.id, parsed.data.ingredientId));
  if (!ing) {
    res.status(404).json({ error: 'Bahan baku tidak ditemukan' });
    return;
  }

  const before = ing.currentStock;
  const after = Math.round(parsed.data.actualStock * 100) / 100;
  const diff = Math.round((after - before) * 100) / 100;

  await db
    .update(ingredients)
    .set({ currentStock: after, updatedAt: new Date() })
    .where(eq(ingredients.id, ing.id));

  await db.insert(stockLedger).values({
    id: uid('sl'),
    ingredientId: ing.id,
    type: 'opname',
    quantityChange: diff,
    stockBefore: before,
    stockAfter: after,
    reason: parsed.data.reason,
    userId: req.authUser!.id,
  });

  broadcastEvent('stock:updated', { ingredientId: ing.id });
  res.json({ ok: true, stockBefore: before, stockAfter: after, diff });
});

// 5. Riwayat Pergerakan Stok (Stock Ledger)
inventoryRouter.get('/ledger', async (_req, res) => {
  const db = getDb();
  const rows = await db
    .select({
      id: stockLedger.id,
      ingredientId: stockLedger.ingredientId,
      ingredientName: ingredients.name,
      unit: ingredients.unit,
      type: stockLedger.type,
      quantityChange: stockLedger.quantityChange,
      stockBefore: stockLedger.stockBefore,
      stockAfter: stockLedger.stockAfter,
      referenceId: stockLedger.referenceId,
      reason: stockLedger.reason,
      createdAt: stockLedger.createdAt,
    })
    .from(stockLedger)
    .innerJoin(ingredients, eq(stockLedger.ingredientId, ingredients.id))
    .orderBy(desc(stockLedger.createdAt))
    .limit(100);

  res.json({ ledger: rows });
});

// 6. Resep BOM per menu
inventoryRouter.get('/recipes/:menuId', async (req, res) => {
  const db = getDb();
  const rows = await db
    .select({
      id: recipes.id,
      menuItemId: recipes.menuItemId,
      ingredientId: recipes.ingredientId,
      ingredientName: ingredients.name,
      unit: ingredients.unit,
      quantity: recipes.quantity,
      costPerUnit: ingredients.costPerUnit,
    })
    .from(recipes)
    .innerJoin(ingredients, eq(recipes.ingredientId, ingredients.id))
    .where(eq(recipes.menuItemId, String(req.params.menuId)));

  const cogs = Math.round(rows.reduce((s, r) => s + r.quantity * r.costPerUnit, 0));
  res.json({ recipes: rows, cogs });
});

inventoryRouter.put('/recipes/:menuId', requireRole('owner'), async (req, res) => {
  const schema = z.object({
    items: z.array(
      z.object({
        ingredientId: z.string().min(1),
        quantity: z.number().positive(),
      })
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input resep BOM tidak valid' });
    return;
  }

  const menuId = String(req.params.menuId);
  const db = getDb();
  await db.delete(recipes).where(eq(recipes.menuItemId, menuId));
  if (parsed.data.items.length > 0) {
    await db.insert(recipes).values(
      parsed.data.items.map((i) => ({
        id: uid('bom'),
        menuItemId: menuId,
        ingredientId: i.ingredientId,
        quantity: i.quantity,
      }))
    );
  }
  invalidateCache('pos_menu');
  broadcastEvent('menu:updated', { menuId: req.params.menuId });
  res.json({ ok: true });
});
