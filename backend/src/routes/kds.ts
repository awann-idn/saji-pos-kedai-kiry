import { Router } from 'express';
import { z } from 'zod';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { menuItems, orderItems, orders, tables } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastEvent } from '../services/realtime.js';
import { invalidateCache } from '../utils/cache.js';
import { getSystemSettings } from '../utils/calc.js';

export const kdsRouter = Router();
kdsRouter.use(requireAuth);

// 1. Antrean KDS real-time (Pending, Preparing, Ready)
kdsRouter.get('/orders', async (_req, res) => {
  const db = getDb();
  const cfg = await getSystemSettings();
  const kdsOrders = await db
    .select()
    .from(orders)
    .where(and(ne(orders.kdsStatus, 'served'), ne(orders.paymentStatus, 'void')))
    .orderBy(asc(orders.createdAt));

  const ids = kdsOrders.map((o) => o.id);
  const items =
    ids.length > 0
      ? await db
          .select()
          .from(orderItems)
          .where(and(inArray(orderItems.orderId, ids), eq(orderItems.status, 'active')))
      : [];

  res.json({
    sla: { warnMinutes: cfg.kdsWarnMinutes, criticalMinutes: cfg.kdsCriticalMinutes },
    orders: kdsOrders.map((o) => ({
      ...o,
      items: items.filter((i) => i.orderId === o.id),
    })),
  });
});

// 2. Ubah status KDS (Pending -> Preparing -> Ready -> Served)
kdsRouter.patch('/orders/:id/status', requireRole('owner', 'dapur', 'kasir'), async (req, res) => {
  const schema = z.object({
    kdsStatus: z.enum(['pending', 'preparing', 'ready', 'served']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Status KDS tidak valid' });
    return;
  }

  const db = getDb();
  const [ord] = await db.select().from(orders).where(eq(orders.id, String(req.params.id)));
  if (!ord) {
    res.status(404).json({ error: 'Order tidak ditemukan' });
    return;
  }

  const nextStatus = parsed.data.kdsStatus;
  await db
    .update(orders)
    .set({
      kdsStatus: nextStatus,
      readyAt: nextStatus === 'ready' ? new Date() : ord.readyAt,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, ord.id));

  // Jika sudah ready dan belum lunas di meja, update status meja jadi waiting_payment
  if (nextStatus === 'ready' && ord.tableId && ord.paymentStatus !== 'paid') {
    await db
      .update(tables)
      .set({ status: 'waiting_payment' })
      .where(eq(tables.id, ord.tableId));
    broadcastEvent('table:updated', { tableId: ord.tableId });
  }

  broadcastEvent('kds:updated', {
    orderId: ord.id,
    orderNumber: ord.orderNumber,
    tableName: ord.tableName,
    queueNumber: ord.queueNumber,
    kdsStatus: nextStatus,
  });

  res.json({ ok: true, kdsStatus: nextStatus });
});

// 3. Toggle ketersediaan menu (Available / Sold Out) dari layar Dapur / Owner
kdsRouter.patch('/menu/:id/availability', requireRole('owner', 'dapur'), async (req, res) => {
  const schema = z.object({ isAvailable: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input isAvailable harus boolean' });
    return;
  }

  const db = getDb();
  const [menu] = await db.select().from(menuItems).where(eq(menuItems.id, String(req.params.id)));
  if (!menu) {
    res.status(404).json({ error: 'Menu tidak ditemukan' });
    return;
  }

  await db
    .update(menuItems)
    .set({ isAvailable: parsed.data.isAvailable })
    .where(eq(menuItems.id, menu.id));

  invalidateCache('pos_menu');
  broadcastEvent('menu:updated', { menuId: menu.id, isAvailable: parsed.data.isAvailable });
  res.json({ ok: true, isAvailable: parsed.data.isAvailable });
});
