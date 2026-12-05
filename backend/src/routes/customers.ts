import { Router } from 'express';
import { z } from 'zod';
import { desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { customers, orderItems, orders } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uid } from '../utils/calc.js';

export const customersRouter = Router();
customersRouter.use(requireAuth);

// 1. Cari member berdasarkan nama / nomor WhatsApp
customersRouter.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const db = getDb();
  const rows = q
    ? await db
        .select()
        .from(customers)
        .where(or(ilike(customers.name, `%${q}%`), ilike(customers.phone, `%${q}%`)))
        .orderBy(desc(customers.totalSpent))
    : await db.select().from(customers).orderBy(desc(customers.totalSpent));

  res.json({ customers: rows });
});

// 2. Daftar member baru
customersRouter.post('/', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    phone: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data member tidak valid' });
    return;
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(customers)
    .where(eq(customers.phone, parsed.data.phone.trim()));
  if (existing) {
    res.status(409).json({ error: 'Nomor WhatsApp sudah terdaftar' });
    return;
  }

  const id = uid('cust');
  const row = {
    id,
    name: parsed.data.name.trim(),
    phone: parsed.data.phone.trim(),
    points: 0,
    tier: 'Regular',
    totalSpent: 0,
    visitCount: 0,
  };
  await db.insert(customers).values(row);
  res.status(201).json({ customer: row });
});

// 3. Detail member + riwayat transaksi + menu favorit
customersRouter.get('/:id', async (req, res) => {
  const db = getDb();
  const [cust] = await db.select().from(customers).where(eq(customers.id, String(req.params.id)));
  if (!cust) {
    res.status(404).json({ error: 'Member tidak ditemukan' });
    return;
  }

  const custOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.customerId, cust.id))
    .orderBy(desc(orders.createdAt))
    .limit(20);

  const ordIds = custOrders.map((o) => o.id);
  const items =
    ordIds.length > 0
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ordIds))
      : [];

  const freq: Record<string, number> = {};
  for (const i of items) {
    if (i.status === 'active') {
      freq[i.menuName] = (freq[i.menuName] || 0) + i.quantity;
    }
  }
  const favoriteMenu =
    Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Belum ada';

  res.json({
    customer: cust,
    favoriteMenu,
    orders: custOrders,
  });
});
