import { Router } from 'express';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { ingredients, menuItems, orderItems, orders, voidLogs } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireRole('owner'));

function parseDaysParam(daysQuery: unknown): number {
  const n = Number(daysQuery);
  return Number.isFinite(n) && n > 0 && n <= 365 ? Math.floor(n) : 7;
}

// 1. Ringkasan KPI & Laba Kotor / HPP
reportsRouter.get('/summary', async (req, res) => {
  const days = parseDaysParam(req.query.days);
  const since = new Date(Date.now() - days * 86400_000);
  const db = getDb();

  const paidOrders = await db
    .select()
    .from(orders)
    .where(and(eq(orders.paymentStatus, 'paid'), gte(orders.createdAt, since)));

  const grossSales = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
  const netSales = paidOrders.reduce((s, o) => s + (o.subtotal - o.discountAmount), 0);
  const totalTax = paidOrders.reduce((s, o) => s + o.taxAmount, 0);
  const totalService = paidOrders.reduce((s, o) => s + o.serviceChargeAmount, 0);
  const totalCogs = paidOrders.reduce((s, o) => s + o.cogsTotal, 0);
  const grossProfit = netSales - totalCogs;
  const marginPercent = netSales > 0 ? Math.round((grossProfit / netSales) * 1000) / 10 : 0;
  const totalTransactions = paidOrders.length;
  const aov = totalTransactions > 0 ? Math.round(grossSales / totalTransactions) : 0;

  const allIng = await db.select().from(ingredients);
  const lowStockCount = allIng.filter((i) => i.currentStock <= i.minStock).length;

  // Omzet per hari untuk grafik tren
  const dailyMap: Record<string, { date: string; revenue: number; profit: number; orders: number }> = {};
  for (const o of paidOrders) {
    const key = new Date(o.createdAt).toISOString().slice(0, 10);
    if (!dailyMap[key]) dailyMap[key] = { date: key, revenue: 0, profit: 0, orders: 0 };
    dailyMap[key].revenue += o.totalAmount;
    dailyMap[key].profit += o.subtotal - o.discountAmount - o.cogsTotal;
    dailyMap[key].orders += 1;
  }

  res.json({
    days,
    kpi: {
      grossSales,
      netSales,
      totalTax,
      totalService,
      totalCogs,
      grossProfit,
      marginPercent,
      totalTransactions,
      aov,
      lowStockCount,
    },
    dailyTrend: Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)),
  });
});

// 2. Profitabilitas Menu (Best Sellers, Slow Moving, HPP & Margin per Menu)
reportsRouter.get('/menu-profitability', async (req, res) => {
  const days = parseDaysParam(req.query.days);
  const since = new Date(Date.now() - days * 86400_000);
  const db = getDb();

  const paidOrders = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.paymentStatus, 'paid'), gte(orders.createdAt, since)));

  const ordIds = paidOrders.map((o) => o.id);
  const allMenus = await db.select().from(menuItems);
  const soldItems =
    ordIds.length > 0
      ? await db
          .select()
          .from(orderItems)
          .where(and(inArray(orderItems.orderId, ordIds), eq(orderItems.status, 'active')))
      : [];

  const stats: Record<string, { qty: number; revenue: number; cogs: number }> = {};
  for (const i of soldItems) {
    if (!stats[i.menuItemId]) stats[i.menuItemId] = { qty: 0, revenue: 0, cogs: 0 };
    stats[i.menuItemId].qty += i.quantity;
    stats[i.menuItemId].revenue += i.unitPrice * i.quantity;
    stats[i.menuItemId].cogs += i.unitCogs * i.quantity;
  }

  const rows = allMenus
    .map((m) => {
      const s = stats[m.id] || { qty: 0, revenue: 0, cogs: 0 };
      const profit = s.revenue - s.cogs;
      const margin = s.revenue > 0 ? Math.round((profit / s.revenue) * 1000) / 10 : 0;
      return {
        menuId: m.id,
        name: m.name,
        price: m.price,
        qtySold: s.qty,
        revenue: s.revenue,
        cogs: s.cogs,
        grossProfit: profit,
        marginPercent: margin,
      };
    })
    .sort((a, b) => b.qtySold - a.qtySold);

  res.json({
    menus: rows,
    bestSellers: rows.slice(0, 5),
    slowMoving: [...rows].reverse().slice(0, 5),
  });
});

// 3. Peak Hours (Jam Sibuk)
reportsRouter.get('/peak-hours', async (req, res) => {
  const days = parseDaysParam(req.query.days);
  const since = new Date(Date.now() - days * 86400_000);
  const db = getDb();

  const paidOrders = await db
    .select({ createdAt: orders.createdAt, totalAmount: orders.totalAmount })
    .from(orders)
    .where(and(eq(orders.paymentStatus, 'paid'), gte(orders.createdAt, since)));

  const hourly = Array.from({ length: 15 }, (_, idx) => {
    const hour = idx + 8; // 08:00 - 22:00
    return { hour: `${String(hour).padStart(2, '0')}:00`, count: 0, revenue: 0 };
  });

  for (const o of paidOrders) {
    const h = new Date(o.createdAt).getHours();
    if (h >= 8 && h <= 22) {
      hourly[h - 8].count += 1;
      hourly[h - 8].revenue += o.totalAmount;
    }
  }

  res.json({ peakHours: hourly });
});

// 4. Audit Log Void
reportsRouter.get('/void-logs', async (_req, res) => {
  const db = getDb();
  const rows = await db.select().from(voidLogs).orderBy(desc(voidLogs.createdAt)).limit(50);
  res.json({ logs: rows });
});

// 5. Export Laporan CSV (siap buka di Excel)
reportsRouter.get('/export/csv', async (req, res) => {
  const days = parseDaysParam(req.query.days);
  const since = new Date(Date.now() - days * 86400_000);
  const db = getDb();

  const paidOrders = await db
    .select()
    .from(orders)
    .where(and(eq(orders.paymentStatus, 'paid'), gte(orders.createdAt, since)))
    .orderBy(desc(orders.createdAt));

  const header =
    'No Order,Tanggal,Tipe,Meja/Pelanggan,Subtotal,Diskon,Pajak,Service,Total,HPP (COGS),Laba Kotor\n';
  const lines = paidOrders.map((o) => {
    const net = o.subtotal - o.discountAmount;
    const profit = net - o.cogsTotal;
    const target = (o.tableName || o.customerName || '-').replaceAll(',', ' ');
    return [
      o.orderNumber,
      new Date(o.createdAt).toISOString(),
      o.orderType,
      target,
      o.subtotal,
      o.discountAmount,
      o.taxAmount,
      o.serviceChargeAmount,
      o.totalAmount,
      o.cogsTotal,
      profit,
    ].join(',');
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-saji-pos-${days}hari.csv"`);
  res.send('\uFEFF' + header + lines.join('\n'));
});
