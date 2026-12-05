import { Router } from 'express';
import { z } from 'zod';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import {
  categories,
  customers,
  ingredients,
  menuItems,
  orderItems,
  orders,
  payments,
  shifts,
  tables,
  user,
  voidLogs,
} from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastEvent } from '../services/realtime.js';
import { getCache, setCache } from '../utils/cache.js';
import {
  calculateMenuCogsMap,
  calculateOrderTotals,
  deductStockForOrderItems,
  determineTier,
  getSystemSettings,
  uid,
} from '../utils/calc.js';

export const posRouter = Router();

posRouter.use(requireAuth);

// 0. Bootstrap gabungan (1 request untuk load awal POS: menu, meja, active orders, settings, lowStock)
posRouter.get('/bootstrap', async (_req, res) => {
  const db = getDb();
  let menuPayload = getCache<{ categories: unknown[]; items: unknown[] }>('pos_menu');

  const [cats, items, tableRows, activeOrders, cfg, allIng] = await Promise.all([
    menuPayload ? Promise.resolve(null) : db.select().from(categories).orderBy(asc(categories.sortOrder)),
    menuPayload ? Promise.resolve(null) : db.select().from(menuItems).orderBy(asc(menuItems.name)),
    db.select().from(tables).orderBy(asc(tables.number)),
    db
      .select()
      .from(orders)
      .where(and(ne(orders.paymentStatus, 'paid'), ne(orders.paymentStatus, 'void')))
      .orderBy(desc(orders.createdAt)),
    getSystemSettings(),
    db.select({ currentStock: ingredients.currentStock, minStock: ingredients.minStock }).from(ingredients),
  ]);

  if (!menuPayload && cats && items) {
    const cogsMap = await calculateMenuCogsMap(items.map((m) => m.id));
    menuPayload = {
      categories: cats,
      items: items.map((m) => ({ ...m, cogs: cogsMap[m.id] || 0 })),
    };
    setCache('pos_menu', menuPayload, 60_000);
  }

  const ids = activeOrders.map((o) => o.id);
  const [oItems, oPays] =
    ids.length > 0
      ? await Promise.all([
          db.select().from(orderItems).where(inArray(orderItems.orderId, ids)),
          db.select().from(payments).where(inArray(payments.orderId, ids)),
        ])
      : [[], []];

  const orderMap = Object.fromEntries(activeOrders.map((o) => [o.id, o]));
  const lowStockCount = allIng.filter((i) => i.currentStock <= i.minStock).length;

  res.json({
    categories: menuPayload?.categories || [],
    items: menuPayload?.items || [],
    tables: tableRows.map((t) => ({
      ...t,
      activeOrder: t.activeOrderId ? orderMap[t.activeOrderId] || null : null,
    })),
    orders: activeOrders.map((o) => {
      const itemsForOrder = oItems.filter((i) => i.orderId === o.id);
      const paysForOrder = oPays.filter((p) => p.orderId === o.id);
      const paidAmount = paysForOrder.reduce((s, p) => s + p.amount, 0);
      return {
        ...o,
        items: itemsForOrder,
        payments: paysForOrder,
        paidAmount,
        remainingAmount: Math.max(0, o.totalAmount - paidAmount),
      };
    }),
    settings: cfg,
    lowStockCount,
  });
});

// 1. Katalog Menu & Kategori (cached 60s, di-invalidate saat menu/resep berubah)
posRouter.get('/menu', async (_req, res) => {
  const cached = getCache<{ categories: unknown[]; items: unknown[] }>('pos_menu');
  if (cached) {
    res.json(cached);
    return;
  }
  const db = getDb();
  const [cats, items] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(menuItems).orderBy(asc(menuItems.name)),
  ]);
  const cogsMap = await calculateMenuCogsMap(items.map((m) => m.id));
  const itemsWithCogs = items.map((m) => ({
    ...m,
    cogs: cogsMap[m.id] || 0,
  }));
  const payload = { categories: cats, items: itemsWithCogs };
  setCache('pos_menu', payload, 60_000);
  res.json(payload);
});

// 2. Denah Meja (12 meja + ringkasan active order)
posRouter.get('/tables', async (_req, res) => {
  const db = getDb();
  const tableRows = await db.select().from(tables).orderBy(asc(tables.number));
  const activeOrderIds = tableRows
    .map((t) => t.activeOrderId)
    .filter((id): id is string => Boolean(id));

  let orderMap: Record<string, typeof orders.$inferSelect> = {};
  if (activeOrderIds.length > 0) {
    const activeOrders = await db
      .select()
      .from(orders)
      .where(inArray(orders.id, activeOrderIds));
    orderMap = Object.fromEntries(activeOrders.map((o) => [o.id, o]));
  }

  res.json({
    tables: tableRows.map((t) => ({
      ...t,
      activeOrder: t.activeOrderId ? orderMap[t.activeOrderId] || null : null,
    })),
  });
});

// 3. Move Table (Pindah Meja)
posRouter.post('/tables/move', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    fromTableId: z.string().min(1),
    toTableId: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input tidak valid' });
    return;
  }

  const { fromTableId, toTableId } = parsed.data;
  if (fromTableId === toTableId) {
    res.status(400).json({ error: 'Meja asal dan tujuan tidak boleh sama' });
    return;
  }

  const db = getDb();
  const [fromTbl] = await db.select().from(tables).where(eq(tables.id, fromTableId));
  const [toTbl] = await db.select().from(tables).where(eq(tables.id, toTableId));

  if (!fromTbl || !toTbl) {
    res.status(404).json({ error: 'Meja tidak ditemukan' });
    return;
  }
  if (!fromTbl.activeOrderId) {
    res.status(400).json({ error: 'Meja asal tidak memiliki pesanan aktif' });
    return;
  }
  if (toTbl.status !== 'empty' || toTbl.activeOrderId) {
    res.status(400).json({ error: `${toTbl.name} sedang terisi. Gunakan Gabung Meja jika ingin menyatukan.` });
    return;
  }

  await db
    .update(orders)
    .set({ tableId: toTbl.id, tableName: toTbl.name, updatedAt: new Date() })
    .where(eq(orders.id, fromTbl.activeOrderId));

  await db
    .update(tables)
    .set({ status: fromTbl.status, activeOrderId: fromTbl.activeOrderId })
    .where(eq(tables.id, toTbl.id));

  await db
    .update(tables)
    .set({ status: 'empty', activeOrderId: null, mergedWithTableId: null })
    .where(eq(tables.id, fromTbl.id));

  broadcastEvent('table:updated', { fromTableId, toTableId });
  res.json({ ok: true, message: `Pesanan dipindahkan dari ${fromTbl.name} ke ${toTbl.name}` });
});

// 4. Merge Table (Gabung Meja)
posRouter.post('/tables/merge', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    sourceTableId: z.string().min(1),
    targetTableId: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input tidak valid' });
    return;
  }

  const { sourceTableId, targetTableId } = parsed.data;
  if (sourceTableId === targetTableId) {
    res.status(400).json({ error: 'Pilih dua meja yang berbeda' });
    return;
  }

  const db = getDb();
  const [srcTbl] = await db.select().from(tables).where(eq(tables.id, sourceTableId));
  const [tgtTbl] = await db.select().from(tables).where(eq(tables.id, targetTableId));

  if (!srcTbl || !tgtTbl) {
    res.status(404).json({ error: 'Meja tidak ditemukan' });
    return;
  }
  if (!tgtTbl.activeOrderId) {
    res.status(400).json({ error: 'Meja tujuan harus memiliki pesanan aktif' });
    return;
  }

  // Jika meja sumber juga punya order aktif, gabungkan item-nya ke order tujuan
  if (srcTbl.activeOrderId && srcTbl.activeOrderId !== tgtTbl.activeOrderId) {
    const srcOrderId = srcTbl.activeOrderId;
    const tgtOrderId = tgtTbl.activeOrderId;

    await db
      .update(orderItems)
      .set({ orderId: tgtOrderId })
      .where(eq(orderItems.orderId, srcOrderId));

    const [tgtOrder] = await db.select().from(orders).where(eq(orders.id, tgtOrderId));
    const allItems = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, tgtOrderId), eq(orderItems.status, 'active')));

    const cfg = await getSystemSettings();
    const subtotal = allItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const cogsTotal = allItems.reduce((s, i) => s + i.unitCogs * i.quantity, 0);
    const totals = calculateOrderTotals(
      subtotal,
      tgtOrder?.discountAmount || 0,
      'dine_in',
      cfg
    );

    await db
      .update(orders)
      .set({
        subtotal,
        cogsTotal,
        taxAmount: totals.taxAmount,
        serviceChargeAmount: totals.serviceChargeAmount,
        totalAmount: totals.totalAmount,
        tableName: `${tgtTbl.name} + ${srcTbl.name}`,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, tgtOrderId));

    await db
      .update(orders)
      .set({ paymentStatus: 'void', notes: `Digabung ke ${tgtTbl.name}`, updatedAt: new Date() })
      .where(eq(orders.id, srcOrderId));
  }

  await db
    .update(tables)
    .set({ status: tgtTbl.status, activeOrderId: tgtTbl.activeOrderId, mergedWithTableId: tgtTbl.id })
    .where(eq(tables.id, srcTbl.id));

  broadcastEvent('table:updated', { sourceTableId, targetTableId });
  broadcastEvent('order:updated', { orderId: tgtTbl.activeOrderId });
  res.json({ ok: true, message: `${srcTbl.name} digabungkan ke ${tgtTbl.name}` });
});

// 5. Buat Order Baru (Dine-in / Take-away)
posRouter.post('/orders', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    orderType: z.enum(['dine_in', 'take_away']),
    tableId: z.string().nullable().optional(),
    customerName: z.string().nullable().optional(),
    queueNumber: z.string().nullable().optional(),
    customerId: z.string().nullable().optional(),
    pointsToRedeem: z.number().int().min(0).optional().default(0),
    notes: z.string().optional().default(''),
    items: z
      .array(
        z.object({
          menuItemId: z.string().min(1),
          quantity: z.number().int().positive(),
          variant: z.string().optional().default(''),
          notes: z.string().optional().default(''),
        })
      )
      .min(1, 'Keranjang pesanan tidak boleh kosong'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input pesanan tidak valid' });
    return;
  }

  const data = parsed.data;
  const db = getDb();

  if (data.orderType === 'dine_in' && !data.tableId) {
    res.status(400).json({ error: 'Pesanan Dine-in wajib memilih nomor meja' });
    return;
  }
  if (data.orderType === 'take_away' && !data.customerName?.trim()) {
    res.status(400).json({ error: 'Pesanan Take-away wajib mengisi nama pelanggan' });
    return;
  }

  let tableName: string | null = null;
  if (data.orderType === 'dine_in' && data.tableId) {
    const [tbl] = await db.select().from(tables).where(eq(tables.id, data.tableId));
    if (!tbl) {
      res.status(404).json({ error: 'Meja tidak ditemukan' });
      return;
    }
    if (tbl.status !== 'empty' && tbl.activeOrderId) {
      res.status(400).json({ error: `${tbl.name} sedang terisi` });
      return;
    }
    tableName = tbl.name;
  }

  const menuIds = [...new Set(data.items.map((i) => i.menuItemId))];
  const menuRows = await db.select().from(menuItems).where(inArray(menuItems.id, menuIds));
  const menuMap = Object.fromEntries(menuRows.map((m) => [m.id, m]));

  for (const item of data.items) {
    const m = menuMap[item.menuItemId];
    if (!m) {
      res.status(404).json({ error: `Menu ${item.menuItemId} tidak ditemukan` });
      return;
    }
    if (!m.isAvailable) {
      res.status(400).json({ error: `Menu "${m.name}" sedang Sold Out` });
      return;
    }
  }

  const cfg = await getSystemSettings();
  const cogsMap = await calculateMenuCogsMap(menuIds);

  let subtotal = 0;
  let cogsTotal = 0;
  const orderId = uid('ord');

  const itemInserts = data.items.map((i) => {
    const m = menuMap[i.menuItemId];
    const unitCogs = cogsMap[m.id] || 0;
    subtotal += m.price * i.quantity;
    cogsTotal += unitCogs * i.quantity;
    return {
      id: uid('oi'),
      orderId,
      menuItemId: m.id,
      menuName: m.name,
      unitPrice: m.price,
      unitCogs,
      quantity: i.quantity,
      variant: i.variant || '',
      notes: i.notes || '',
      status: 'active',
      isPaid: false,
    };
  });

  // Validasi redeem poin member
  let discountAmount = 0;
  let pointsRedeemed = 0;
  if (data.customerId && data.pointsToRedeem > 0) {
    const [cust] = await db.select().from(customers).where(eq(customers.id, data.customerId));
    if (!cust) {
      res.status(404).json({ error: 'Member tidak ditemukan' });
      return;
    }
    if (cust.points < data.pointsToRedeem) {
      res.status(400).json({ error: 'Poin member tidak mencukupi' });
      return;
    }
    pointsRedeemed = data.pointsToRedeem;
    discountAmount = Math.min(subtotal, pointsRedeemed * cfg.pointRedeemValue);
  }

  const totals = calculateOrderTotals(subtotal, discountAmount, data.orderType, cfg);

  // Cari shift aktif kasir
  const [activeShift] = await db
    .select()
    .from(shifts)
    .where(and(eq(shifts.cashierId, req.authUser!.id), eq(shifts.status, 'open')));

  const orderNumber = `KK-${Date.now().toString().slice(-6)}`;
  const queueNumber =
    data.orderType === 'take_away'
      ? data.queueNumber?.trim() || `A-${Math.floor(10 + Math.random() * 89)}`
      : null;

  await db.insert(orders).values({
    id: orderId,
    orderNumber,
    orderType: data.orderType,
    tableId: data.orderType === 'dine_in' ? data.tableId || null : null,
    tableName,
    customerName: data.customerName?.trim() || null,
    queueNumber,
    customerId: data.customerId || null,
    cashierId: req.authUser!.id,
    shiftId: activeShift?.id || null,
    kdsStatus: 'pending',
    paymentStatus: 'unpaid',
    subtotal,
    discountAmount,
    pointsRedeemed,
    taxAmount: totals.taxAmount,
    serviceChargeAmount: totals.serviceChargeAmount,
    totalAmount: totals.totalAmount,
    cogsTotal,
    notes: data.notes,
  });

  await db.insert(orderItems).values(itemInserts);

  if (data.orderType === 'dine_in' && data.tableId) {
    await db
      .update(tables)
      .set({ status: 'occupied', activeOrderId: orderId })
      .where(eq(tables.id, data.tableId));
  }

  broadcastEvent('order:created', { orderId, orderNumber });
  broadcastEvent('table:updated', { tableId: data.tableId });
  res.status(201).json({ orderId, orderNumber, totalAmount: totals.totalAmount });
});

// 6. Daftar Active Orders (untuk Bottom Bar Kasir & Cek Tagihan)
posRouter.get('/orders/active', async (_req, res) => {
  const db = getDb();
  const activeOrders = await db
    .select()
    .from(orders)
    .where(and(ne(orders.paymentStatus, 'paid'), ne(orders.paymentStatus, 'void')))
    .orderBy(desc(orders.createdAt));

  const ids = activeOrders.map((o) => o.id);
  const items =
    ids.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
  const pays =
    ids.length > 0 ? await db.select().from(payments).where(inArray(payments.orderId, ids)) : [];

  res.json({
    orders: activeOrders.map((o) => {
      const oItems = items.filter((i) => i.orderId === o.id);
      const oPays = pays.filter((p) => p.orderId === o.id);
      const paidAmount = oPays.reduce((s, p) => s + p.amount, 0);
      return {
        ...o,
        items: oItems,
        payments: oPays,
        paidAmount,
        remainingAmount: Math.max(0, o.totalAmount - paidAmount),
      };
    }),
  });
});

// 7. Detail Order
posRouter.get('/orders/:id', async (req, res) => {
  const db = getDb();
  const [ord] = await db.select().from(orders).where(eq(orders.id, String(req.params.id)));
  if (!ord) {
    res.status(404).json({ error: 'Order tidak ditemukan' });
    return;
  }
  const [items, pays] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, ord.id)),
    db.select().from(payments).where(eq(payments.orderId, ord.id)),
  ]);
  const paidAmount = pays.reduce((s, p) => s + p.amount, 0);
  res.json({
    order: {
      ...ord,
      items,
      payments: pays,
      paidAmount,
      remainingAmount: Math.max(0, ord.totalAmount - paidAmount),
    },
  });
});

// 8. Pembayaran (Full / Split Equal / Split by Item / Multi-Method) + Auto-Deduction Stok & Poin
posRouter.post('/orders/:id/pay', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    mode: z.enum(['full', 'split_equal', 'split_item']).default('full'),
    splitParts: z.number().int().min(2).max(10).optional(),
    itemIds: z.array(z.string()).optional(),
    payments: z
      .array(
        z.object({
          method: z.enum(['cash', 'qris', 'debit', 'credit']),
          amount: z.number().int().positive(),
          cashReceived: z.number().int().nonnegative().optional(),
        })
      )
      .min(1),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pembayaran tidak valid' });
    return;
  }

  const db = getDb();
  const [ord] = await db.select().from(orders).where(eq(orders.id, String(req.params.id)));
  if (!ord) {
    res.status(404).json({ error: 'Order tidak ditemukan' });
    return;
  }
  if (ord.paymentStatus === 'paid' || ord.paymentStatus === 'void') {
    res.status(400).json({ error: `Order sudah berstatus ${ord.paymentStatus}` });
    return;
  }

  const existingPays = await db.select().from(payments).where(eq(payments.orderId, ord.id));
  const alreadyPaid = existingPays.reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, ord.totalAmount - alreadyPaid);

  const items = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, ord.id), eq(orderItems.status, 'active')));

  let dueNow = remaining;
  if (parsed.data.mode === 'split_equal' && parsed.data.splitParts) {
    dueNow = Math.min(remaining, Math.ceil(ord.totalAmount / parsed.data.splitParts));
  } else if (parsed.data.mode === 'split_item' && parsed.data.itemIds?.length) {
    const selectedItems = items.filter((i) => parsed.data.itemIds!.includes(i.id) && !i.isPaid);
    if (selectedItems.length === 0) {
      res.status(400).json({ error: 'Tidak ada item belum lunas yang dipilih untuk split bill' });
      return;
    }
    const selSub = selectedItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const ratio = ord.subtotal > 0 ? selSub / ord.subtotal : 0;
    dueNow = Math.min(remaining, Math.round(ord.totalAmount * ratio));
  }

  const totalTendered = parsed.data.payments.reduce((s, p) => s + p.amount, 0);
  if (totalTendered < dueNow) {
    res.status(400).json({
      error: `Nominal bayar (${totalTendered}) kurang dari tagihan (${dueNow})`,
    });
    return;
  }

  for (const p of parsed.data.payments) {
    if (p.method === 'cash' && p.cashReceived !== undefined && p.cashReceived < p.amount) {
      res.status(400).json({ error: 'Uang tunai diterima lebih kecil dari jumlah bayar tunai' });
      return;
    }
  }

  // Jika pembayaran akan melunaskan order (atau merupakan pembayaran pertama untuk item):
  const isFirstPayment = existingPays.length === 0;
  let lowStockAlerts: string[] = [];
  if (isFirstPayment) {
    try {
      const stockRes = await deductStockForOrderItems(items, ord.id, req.authUser!.id);
      lowStockAlerts = stockRes.lowStockIngredients;
    } catch (stockErr) {
      res.status(400).json({ error: (stockErr as Error).message });
      return;
    }
  }

  const [activeShift] = await db
    .select()
    .from(shifts)
    .where(and(eq(shifts.cashierId, req.authUser!.id), eq(shifts.status, 'open')));

  const payInserts = parsed.data.payments.map((p) => {
    const change =
      p.method === 'cash' && p.cashReceived !== undefined ? Math.max(0, p.cashReceived - p.amount) : 0;
    return {
      id: uid('pay'),
      orderId: ord.id,
      shiftId: activeShift?.id || ord.shiftId || null,
      method: p.method,
      amount: p.amount,
      cashReceived: p.method === 'cash' ? p.cashReceived ?? p.amount : null,
      changeAmount: change,
      splitLabel:
        parsed.data.mode === 'full'
          ? 'Full'
          : parsed.data.mode === 'split_equal'
            ? `Split 1/${parsed.data.splitParts}`
            : 'Split Item',
      cashierId: req.authUser!.id,
    };
  });
  await db.insert(payments).values(payInserts);

  if (parsed.data.mode === 'split_item' && parsed.data.itemIds?.length) {
    await db
      .update(orderItems)
      .set({ isPaid: true })
      .where(inArray(orderItems.id, parsed.data.itemIds));
  }

  const newTotalPaid = alreadyPaid + totalTendered;
  const isNowPaid = newTotalPaid >= ord.totalAmount;

  await db
    .update(orders)
    .set({
      paymentStatus: isNowPaid ? 'paid' : 'partial',
      paidAt: isNowPaid ? new Date() : ord.paidAt,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, ord.id));

  if (isNowPaid) {
    if (parsed.data.mode !== 'split_item') {
      await db.update(orderItems).set({ isPaid: true }).where(eq(orderItems.orderId, ord.id));
    }

    // Kosongkan meja (termasuk meja yang digabung)
    if (ord.tableId) {
      await db
        .update(tables)
        .set({ status: 'empty', activeOrderId: null, mergedWithTableId: null })
        .where(eq(tables.activeOrderId, ord.id));
    }

    // Update customer points & tier
    if (ord.customerId) {
      const cfg = await getSystemSettings();
      const [cust] = await db.select().from(customers).where(eq(customers.id, ord.customerId));
      if (cust) {
        const earned = Math.floor(ord.totalAmount / cfg.pointsPerAmount);
        const newPoints = Math.max(0, cust.points - ord.pointsRedeemed + earned);
        const newTotalSpent = cust.totalSpent + ord.totalAmount;
        await db
          .update(customers)
          .set({
            points: newPoints,
            totalSpent: newTotalSpent,
            visitCount: cust.visitCount + 1,
            tier: determineTier(newTotalSpent),
          })
          .where(eq(customers.id, cust.id));
      }
    }
  } else if (ord.tableId) {
    await db
      .update(tables)
      .set({ status: 'waiting_payment' })
      .where(eq(tables.id, ord.tableId));
  }

  // Update shift expectedCash & totalSales
  if (activeShift) {
    const cashAdded = payInserts
      .filter((p) => p.method === 'cash')
      .reduce((s, p) => s + p.amount, 0);
    await db
      .update(shifts)
      .set({
        expectedCash: activeShift.expectedCash + cashAdded,
        totalSales: activeShift.totalSales + totalTendered,
      })
      .where(eq(shifts.id, activeShift.id));
  }

  broadcastEvent('order:updated', { orderId: ord.id, paymentStatus: isNowPaid ? 'paid' : 'partial' });
  broadcastEvent('table:updated', { tableId: ord.tableId });
  if (isFirstPayment) broadcastEvent('stock:updated', { lowStockAlerts });

  res.json({
    ok: true,
    paymentStatus: isNowPaid ? 'paid' : 'partial',
    remainingAmount: Math.max(0, ord.totalAmount - newTotalPaid),
    changeTotal: payInserts.reduce((s, p) => s + p.changeAmount, 0),
    lowStockAlerts,
  });
});

// 9. Void Transaksi / Item Terproteksi PIN Owner/Supervisor
posRouter.post('/orders/:id/void', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    pin: z.string().min(4, 'PIN Supervisor/Owner wajib diisi'),
    reason: z.string().min(3, 'Alasan void wajib diisi'),
    orderItemId: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input void tidak valid' });
    return;
  }

  const db = getDb();
  // Verifikasi PIN terhadap user dengan role 'owner'
  const owners = await db.select().from(user).where(eq(user.role, 'owner'));
  const approver = owners.find((o) => o.pin && o.pin === parsed.data.pin);
  if (!approver) {
    res.status(403).json({ error: 'PIN Supervisor/Owner tidak valid' });
    return;
  }

  const [ord] = await db.select().from(orders).where(eq(orders.id, String(req.params.id)));
  if (!ord) {
    res.status(404).json({ error: 'Order tidak ditemukan' });
    return;
  }

  if (parsed.data.orderItemId) {
    // Void per item
    const [item] = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.id, parsed.data.orderItemId), eq(orderItems.orderId, ord.id)));
    if (!item || item.status === 'void') {
      res.status(404).json({ error: 'Item tidak ditemukan atau sudah di-void' });
      return;
    }

    await db.update(orderItems).set({ status: 'void' }).where(eq(orderItems.id, item.id));

    const remainingItems = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, ord.id), eq(orderItems.status, 'active')));

    const cfg = await getSystemSettings();
    const subtotal = remainingItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const cogsTotal = remainingItems.reduce((s, i) => s + i.unitCogs * i.quantity, 0);
    const totals = calculateOrderTotals(
      subtotal,
      Math.min(subtotal, ord.discountAmount),
      ord.orderType as 'dine_in' | 'take_away',
      cfg
    );

    const allVoided = remainingItems.length === 0;
    await db
      .update(orders)
      .set({
        subtotal,
        cogsTotal,
        taxAmount: totals.taxAmount,
        serviceChargeAmount: totals.serviceChargeAmount,
        totalAmount: totals.totalAmount,
        paymentStatus: allVoided ? 'void' : ord.paymentStatus,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, ord.id));

    if (allVoided && ord.tableId) {
      await db
        .update(tables)
        .set({ status: 'empty', activeOrderId: null, mergedWithTableId: null })
        .where(eq(tables.activeOrderId, ord.id));
    }

    await db.insert(voidLogs).values({
      id: uid('void'),
      orderId: ord.id,
      orderItemId: item.id,
      voidType: 'item',
      reason: parsed.data.reason,
      amountVoided: item.unitPrice * item.quantity,
      requestedBy: req.authUser!.name,
      approvedBy: approver.name,
    });
  } else {
    // Void seluruh transaksi
    await db
      .update(orders)
      .set({ paymentStatus: 'void', updatedAt: new Date() })
      .where(eq(orders.id, ord.id));

    if (ord.tableId) {
      await db
        .update(tables)
        .set({ status: 'empty', activeOrderId: null, mergedWithTableId: null })
        .where(eq(tables.activeOrderId, ord.id));
    }

    await db.insert(voidLogs).values({
      id: uid('void'),
      orderId: ord.id,
      voidType: 'order',
      reason: parsed.data.reason,
      amountVoided: ord.totalAmount,
      requestedBy: req.authUser!.name,
      approvedBy: approver.name,
    });
  }

  broadcastEvent('order:updated', { orderId: ord.id, voided: true });
  broadcastEvent('table:updated', { tableId: ord.tableId });
  res.json({ ok: true, message: 'Void berhasil dicatat di audit log' });
});
