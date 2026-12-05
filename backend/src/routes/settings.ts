import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { payments, settings, shifts } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastEvent } from '../services/realtime.js';
import { getSystemSettings, uid } from '../utils/calc.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

// 1. Pengaturan Pajak, Service Charge, Poin & KDS SLA
settingsRouter.get('/settings', async (_req, res) => {
  const cfg = await getSystemSettings();
  res.json({ settings: cfg });
});

settingsRouter.put('/settings', requireRole('owner'), async (req, res) => {
  const schema = z.object({
    storeName: z.string().min(2).optional(),
    storeAddress: z.string().optional(),
    storePhone: z.string().optional(),
    taxEnabled: z.boolean().optional(),
    taxRate: z.number().min(0).max(50).optional(),
    taxApplyDineIn: z.boolean().optional(),
    taxApplyTakeAway: z.boolean().optional(),
    serviceChargeEnabled: z.boolean().optional(),
    serviceChargeRate: z.number().min(0).max(50).optional(),
    serviceApplyDineIn: z.boolean().optional(),
    serviceApplyTakeAway: z.boolean().optional(),
    pointsPerAmount: z.number().int().positive().optional(),
    pointRedeemValue: z.number().int().nonnegative().optional(),
    kdsWarnMinutes: z.number().int().positive().optional(),
    kdsCriticalMinutes: z.number().int().positive().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Pengaturan tidak valid' });
    return;
  }

  const db = getDb();
  await db
    .update(settings)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(settings.id, 1));

  const updated = await getSystemSettings();
  res.json({ settings: updated });
});

// 2. Shift Management (Buka & Tutup Shift Kasir)
settingsRouter.get('/shifts/current', async (req, res) => {
  const db = getDb();
  const [activeShift] = await db
    .select()
    .from(shifts)
    .where(and(eq(shifts.cashierId, req.authUser!.id), eq(shifts.status, 'open')));

  if (!activeShift) {
    res.json({ shift: null, breakdown: null });
    return;
  }

  const shiftPayments = await db
    .select()
    .from(payments)
    .where(eq(payments.shiftId, activeShift.id));

  const breakdown = { cash: 0, qris: 0, debit: 0, credit: 0 };
  for (const p of shiftPayments) {
    if (p.method in breakdown) {
      breakdown[p.method as keyof typeof breakdown] += p.amount;
    }
  }

  res.json({ shift: activeShift, breakdown });
});

settingsRouter.get('/shifts', requireRole('owner', 'kasir'), async (_req, res) => {
  const db = getDb();
  const rows = await db.select().from(shifts).orderBy(desc(shifts.openedAt)).limit(20);
  res.json({ shifts: rows });
});

settingsRouter.post('/shifts/open', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    openingCash: z.number().int().nonnegative(),
    notes: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Modal awal kas harus berupa angka >= 0' });
    return;
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(shifts)
    .where(and(eq(shifts.cashierId, req.authUser!.id), eq(shifts.status, 'open')));
  if (existing) {
    res.status(400).json({ error: 'Anda masih memiliki shift yang aktif' });
    return;
  }

  const id = uid('shf');
  const row = {
    id,
    cashierId: req.authUser!.id,
    cashierName: req.authUser!.name,
    openingCash: parsed.data.openingCash,
    expectedCash: parsed.data.openingCash,
    totalSales: 0,
    status: 'open',
    notes: parsed.data.notes,
  };
  await db.insert(shifts).values(row);
  broadcastEvent('shift:updated', { shiftId: id, status: 'open' });
  res.status(201).json({ shift: row });
});

settingsRouter.post('/shifts/close', requireRole('owner', 'kasir'), async (req, res) => {
  const schema = z.object({
    actualCash: z.number().int().nonnegative(),
    notes: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Jumlah uang fisik kas wajib diisi' });
    return;
  }

  const db = getDb();
  const [activeShift] = await db
    .select()
    .from(shifts)
    .where(and(eq(shifts.cashierId, req.authUser!.id), eq(shifts.status, 'open')));
  if (!activeShift) {
    res.status(404).json({ error: 'Tidak ada shift aktif untuk ditutup' });
    return;
  }

  const shiftPayments = await db
    .select()
    .from(payments)
    .where(eq(payments.shiftId, activeShift.id));

  const breakdown = { cash: 0, qris: 0, debit: 0, credit: 0 };
  for (const p of shiftPayments) {
    if (p.method in breakdown) {
      breakdown[p.method as keyof typeof breakdown] += p.amount;
    }
  }

  const expectedCash = activeShift.openingCash + breakdown.cash;
  const cashDifference = parsed.data.actualCash - expectedCash;

  await db
    .update(shifts)
    .set({
      closedAt: new Date(),
      expectedCash,
      actualCash: parsed.data.actualCash,
      cashDifference,
      status: 'closed',
      notes: parsed.data.notes || activeShift.notes,
    })
    .where(eq(shifts.id, activeShift.id));

  broadcastEvent('shift:updated', { shiftId: activeShift.id, status: 'closed' });
  res.json({
    ok: true,
    closingReport: {
      shiftId: activeShift.id,
      cashierName: activeShift.cashierName,
      openingCash: activeShift.openingCash,
      expectedCash,
      actualCash: parsed.data.actualCash,
      cashDifference,
      totalSales: activeShift.totalSales,
      breakdown,
    },
  });
});
