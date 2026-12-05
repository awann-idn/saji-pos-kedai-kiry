import crypto from 'node:crypto';
import { count, eq } from 'drizzle-orm';
import { getDb } from './index.js';
import {
  user,
  settings,
  tables,
  categories,
  menuItems,
  ingredients,
  recipes,
  customers,
  orders,
  orderItems,
  payments,
  stockLedger,
  shifts,
} from './schema.js';
import { getAuth } from '../auth/index.js';

const uid = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

export async function seedDatabase(): Promise<void> {
  const db = getDb();
  const [{ value: userCount }] = await db.select({ value: count() }).from(user);
  if (userCount > 0) {
    return; // Sudah ter-seed
  }

  console.log('Seeding Kedai Kiry data...');
  const auth = getAuth();

  // 1. Seed 3 Users via Better Auth API
  const seedUsers = [
    {
      name: 'Maya Fatimah (Owner)',
      email: 'owner@kedaikiry.id',
      password: 'password123',
      role: 'owner',
      pin: '123456',
    },
    {
      name: 'Nuredy Rahma (Kasir)',
      email: 'kasir@kedaikiry.id',
      password: 'password123',
      role: 'kasir',
      pin: undefined,
    },
    {
      name: 'Juwita Mayasari (Dapur)',
      email: 'dapur@kedaikiry.id',
      password: 'password123',
      role: 'dapur',
      pin: undefined,
    },
  ];

  const userIds: Record<string, string> = {};
  for (const u of seedUsers) {
    const res = await auth.api.signUpEmail({
      body: {
        name: u.name,
        email: u.email,
        password: u.password,
        role: u.role,
        ...(u.pin ? { pin: u.pin } : {}),
      },
    });
    userIds[u.role] = res.user.id;
  }

  // 2. Settings
  await db
    .insert(settings)
    .values({
      id: 1,
      storeName: 'Kedai Kiry',
      storeAddress: 'Jl. Kopi Nusantara No. 12, Palembang',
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
    })
    .onConflictDoNothing();

  // 3. Categories
  const catData = [
    { id: 'cat_makanan', name: 'Makanan', slug: 'makanan', icon: 'utensils', sortOrder: 1 },
    { id: 'cat_minuman', name: 'Minuman', slug: 'minuman', icon: 'coffee', sortOrder: 2 },
    { id: 'cat_camilan', name: 'Camilan', slug: 'camilan', icon: 'cookie', sortOrder: 3 },
    { id: 'cat_paket', name: 'Paket', slug: 'paket', icon: 'package', sortOrder: 4 },
  ];
  await db.insert(categories).values(catData);

  // 4. Ingredients (beberapa diset low-stock untuk testing alert)
  const ingData = [
    { id: 'ing_kopi', name: 'Biji Kopi Arabika', unit: 'g', currentStock: 320, minStock: 400, costPerUnit: 250 }, // LOW
    { id: 'ing_susu', name: 'Susu UHT Full Cream', unit: 'ml', currentStock: 1800, minStock: 2000, costPerUnit: 20 }, // LOW
    { id: 'ing_aren', name: 'Gula Aren Cair', unit: 'ml', currentStock: 450, minStock: 500, costPerUnit: 45 }, // LOW
    { id: 'ing_matcha', name: 'Bubuk Matcha Ceremonial', unit: 'g', currentStock: 800, minStock: 200, costPerUnit: 400 },
    { id: 'ing_teh', name: 'Daun Teh Hitam', unit: 'g', currentStock: 1200, minStock: 300, costPerUnit: 120 },
    { id: 'ing_lemon', name: 'Sirup Lemon', unit: 'ml', currentStock: 1500, minStock: 300, costPerUnit: 35 },
    { id: 'ing_cup', name: 'Cup Plastik 16oz + Lid', unit: 'pcs', currentStock: 280, minStock: 50, costPerUnit: 800 },
    { id: 'ing_beras', name: 'Beras Pandan Wangi', unit: 'g', currentStock: 15000, minStock: 3000, costPerUnit: 18 },
    { id: 'ing_ayam', name: 'Daging Ayam Fillet', unit: 'g', currentStock: 8500, minStock: 2000, costPerUnit: 65 },
    { id: 'ing_telur', name: 'Telur Ayam Negeri', unit: 'pcs', currentStock: 90, minStock: 24, costPerUnit: 2000 },
    { id: 'ing_mie', name: 'Mie Telur Kering', unit: 'g', currentStock: 6000, minStock: 1500, costPerUnit: 25 },
    { id: 'ing_bumbu', name: 'Bumbu Dasar Rempah', unit: 'g', currentStock: 3000, minStock: 500, costPerUnit: 50 },
    { id: 'ing_kentang', name: 'Kentang Shoestring', unit: 'g', currentStock: 5000, minStock: 1000, costPerUnit: 42 },
    { id: 'ing_tepung', name: 'Tepung Roti & Krispi', unit: 'g', currentStock: 4000, minStock: 800, costPerUnit: 22 },
    { id: 'ing_pisang', name: 'Pisang Kepok', unit: 'pcs', currentStock: 45, minStock: 15, costPerUnit: 1500 },
    { id: 'ing_coklat', name: 'Saus Coklat & Keju', unit: 'g', currentStock: 2200, minStock: 400, costPerUnit: 60 },
    { id: 'ing_roti', name: 'Roti Tawar Tebal', unit: 'pcs', currentStock: 40, minStock: 10, costPerUnit: 3000 },
    { id: 'ing_box', name: 'Kemasan Take-away Bowl', unit: 'pcs', currentStock: 180, minStock: 40, costPerUnit: 1200 },
  ];
  await db.insert(ingredients).values(ingData);

  // 5. Menu Items (16 items)
  const menuData = [
    { id: 'menu_nasgor', categoryId: 'cat_makanan', name: 'Nasi Goreng Kiry Spesial', description: 'Nasi goreng rempah dengan ayam suwir & telur mata sapi', price: 28000, prepStation: 'kitchen', variants: ['Original', 'Sedang', 'Pedas'] },
    { id: 'menu_ricebowl', categoryId: 'cat_makanan', name: 'Chicken Katsu Rice Bowl', description: 'Ayam katsu renyah saus teriyaki & nasi hangat', price: 32000, prepStation: 'kitchen', variants: ['Teriyaki', 'Blackpepper', 'Sambal Matah'] },
    { id: 'menu_miegoreng', categoryId: 'cat_makanan', name: 'Mie Goreng Jawa', description: 'Mie goreng manis gurih dengan sayuran & telur', price: 25000, prepStation: 'kitchen', variants: ['Normal', 'Pedas'] },
    { id: 'menu_ayambakar', categoryId: 'cat_makanan', name: 'Ayam Bakar Madu + Nasi', description: 'Ayam fillet bakar saus madu & lalapan', price: 34000, prepStation: 'kitchen', variants: ['Sambal Terasi', 'Sambal Ijo'] },
    { id: 'menu_soto', categoryId: 'cat_makanan', name: 'Rice Bowl Ayam Geprek', description: 'Ayam krispi geprek sambal bawang', price: 27000, prepStation: 'kitchen', variants: ['Level 1', 'Level 3', 'Level 5'] },
    { id: 'menu_kopisusu', categoryId: 'cat_minuman', name: 'Es Kopi Susu Gula Aren', description: 'Signature espresso arabika, susu segar & gula aren', price: 22000, prepStation: 'bar', variants: ['Normal Ice', 'Less Ice', 'Extra Shot'] },
    { id: 'menu_americano', categoryId: 'cat_minuman', name: 'Iced Americano', description: 'Double shot espresso arabika dingin', price: 18000, prepStation: 'bar', variants: ['Normal Ice', 'Less Ice', 'Hot'] },
    { id: 'menu_latte', categoryId: 'cat_minuman', name: 'Cafe Latte', description: 'Espresso dengan steamed milk creamy', price: 24000, prepStation: 'bar', variants: ['Ice', 'Hot'] },
    { id: 'menu_matcha', categoryId: 'cat_minuman', name: 'Matcha Latte', description: 'Pure ceremonial matcha dengan susu full cream', price: 26000, prepStation: 'bar', variants: ['Ice', 'Hot', 'Less Sugar'] },
    { id: 'menu_lemontea', categoryId: 'cat_minuman', name: 'Iced Lemon Tea', description: 'Teh hitam seduh segar dengan sirup lemon', price: 15000, prepStation: 'bar', variants: ['Normal Ice', 'Less Ice'] },
    { id: 'menu_kentang', categoryId: 'cat_camilan', name: 'French Fries', description: 'Kentang goreng renyah dengan saus sambal & mayo', price: 18000, prepStation: 'kitchen', variants: ['Original', 'BBQ', 'Keju'] },
    { id: 'menu_pisang', categoryId: 'cat_camilan', name: 'Pisang Bakar Coklat Keju', description: 'Pisang kepok bakar topping coklat leleh & keju parut', price: 20000, prepStation: 'kitchen', variants: ['Coklat Keju', 'Gula Aren'] },
    { id: 'menu_rotibakar', categoryId: 'cat_camilan', name: 'Roti Bakar Signature', description: 'Roti tawar tebal panggang mentega coklat keju', price: 21000, prepStation: 'kitchen', variants: ['Coklat Keju', 'Srikaya'] },
    { id: 'menu_karage', categoryId: 'cat_camilan', name: 'Chicken Pop Karage', description: 'Potongan ayam krispi gurih ukuran sharing', price: 24000, prepStation: 'kitchen', variants: ['Original', 'Spicy'] },
    { id: 'menu_paket1', categoryId: 'cat_paket', name: 'Paket Hemat Ngopi & Roti', description: 'Es Kopi Susu Gula Aren + Roti Bakar Signature', price: 38000, prepStation: 'bar', variants: ['Normal Ice', 'Less Ice'] },
    { id: 'menu_paket2', categoryId: 'cat_paket', name: 'Paket Kenyang Kiry', description: 'Chicken Katsu Rice Bowl + Iced Lemon Tea', price: 42000, prepStation: 'kitchen', variants: ['Teriyaki', 'Blackpepper'] },
  ];
  await db.insert(menuItems).values(menuData);

  // 6. Recipes (BOM)
  const bomList: Array<[string, string, number]> = [
    ['menu_nasgor', 'ing_beras', 200], ['menu_nasgor', 'ing_ayam', 80], ['menu_nasgor', 'ing_telur', 1], ['menu_nasgor', 'ing_bumbu', 30], ['menu_nasgor', 'ing_box', 1],
    ['menu_ricebowl', 'ing_beras', 180], ['menu_ricebowl', 'ing_ayam', 120], ['menu_ricebowl', 'ing_tepung', 40], ['menu_ricebowl', 'ing_box', 1],
    ['menu_miegoreng', 'ing_mie', 150], ['menu_miegoreng', 'ing_telur', 1], ['menu_miegoreng', 'ing_bumbu', 25], ['menu_miegoreng', 'ing_box', 1],
    ['menu_ayambakar', 'ing_beras', 200], ['menu_ayambakar', 'ing_ayam', 150], ['menu_ayambakar', 'ing_bumbu', 35], ['menu_ayambakar', 'ing_box', 1],
    ['menu_soto', 'ing_beras', 180], ['menu_soto', 'ing_ayam', 110], ['menu_soto', 'ing_tepung', 35], ['menu_soto', 'ing_bumbu', 20],
    ['menu_kopisusu', 'ing_kopi', 18], ['menu_kopisusu', 'ing_susu', 120], ['menu_kopisusu', 'ing_aren', 20], ['menu_kopisusu', 'ing_cup', 1],
    ['menu_americano', 'ing_kopi', 18], ['menu_americano', 'ing_cup', 1],
    ['menu_latte', 'ing_kopi', 18], ['menu_latte', 'ing_susu', 160], ['menu_latte', 'ing_cup', 1],
    ['menu_matcha', 'ing_matcha', 12], ['menu_matcha', 'ing_susu', 160], ['menu_matcha', 'ing_cup', 1],
    ['menu_lemontea', 'ing_teh', 8], ['menu_lemontea', 'ing_lemon', 30], ['menu_lemontea', 'ing_cup', 1],
    ['menu_kentang', 'ing_kentang', 180], ['menu_kentang', 'ing_bumbu', 10],
    ['menu_pisang', 'ing_pisang', 2], ['menu_pisang', 'ing_coklat', 35],
    ['menu_rotibakar', 'ing_roti', 2], ['menu_rotibakar', 'ing_coklat', 40],
    ['menu_karage', 'ing_ayam', 130], ['menu_karage', 'ing_tepung', 45],
    ['menu_paket1', 'ing_kopi', 18], ['menu_paket1', 'ing_susu', 120], ['menu_paket1', 'ing_aren', 20], ['menu_paket1', 'ing_cup', 1], ['menu_paket1', 'ing_roti', 2], ['menu_paket1', 'ing_coklat', 35],
    ['menu_paket2', 'ing_beras', 180], ['menu_paket2', 'ing_ayam', 120], ['menu_paket2', 'ing_tepung', 40], ['menu_paket2', 'ing_teh', 8], ['menu_paket2', 'ing_lemon', 30], ['menu_paket2', 'ing_cup', 1],
  ];
  await db.insert(recipes).values(
    bomList.map(([menuItemId, ingredientId, quantity]) => ({
      id: uid('bom'),
      menuItemId,
      ingredientId,
      quantity,
    }))
  );

  // Hitung HPP tiap menu untuk seed orders
  const ingMap = Object.fromEntries(ingData.map((i) => [i.id, i]));
  const cogsByMenu: Record<string, number> = {};
  for (const m of menuData) {
    const mRecipes = bomList.filter(([mid]) => mid === m.id);
    cogsByMenu[m.id] = Math.round(
      mRecipes.reduce((acc, [, iid, qty]) => acc + (ingMap[iid]?.costPerUnit || 0) * qty, 0)
    );
  }
  const menuMap = Object.fromEntries(menuData.map((m) => [m.id, m]));

  // 7. 12 Tables
  const tableData = Array.from({ length: 12 }, (_, idx) => {
    const num = idx + 1;
    const area = num <= 6 ? 'Indoor' : num <= 10 ? 'Outdoor' : 'VIP';
    const capacity = num >= 11 ? 6 : num % 2 === 0 ? 4 : 2;
    return {
      id: `tbl_${num}`,
      number: num,
      name: `Meja ${num}`,
      capacity,
      area,
      status: 'empty',
      activeOrderId: null as string | null,
      mergedWithTableId: null as string | null,
    };
  });
  await db.insert(tables).values(tableData);

  // 8. Customers (5 members)
  const custData = [
    { id: 'cust_1', name: 'Andi Wijaya', phone: '081234567891', points: 45, tier: 'Silver', totalSpent: 450000, visitCount: 8 },
    { id: 'cust_2', name: 'Siti Rahmawati', phone: '081234567892', points: 120, tier: 'Gold', totalSpent: 1250000, visitCount: 19 },
    { id: 'cust_3', name: 'Budi Santoso', phone: '081234567893', points: 18, tier: 'Regular', totalSpent: 185000, visitCount: 3 },
    { id: 'cust_4', name: 'Rina Marlina', phone: '081234567894', points: 62, tier: 'Silver', totalSpent: 640000, visitCount: 11 },
    { id: 'cust_5', name: 'Dimas Pratama', phone: '081234567895', points: 95, tier: 'Gold', totalSpent: 980000, visitCount: 15 },
  ];
  await db.insert(customers).values(custData);

  // 9. Historical orders (7 hari terakhir) supaya Dashboard, Peak Hours, & HPP langsung terisi
  const now = Date.now();
  const samplePairs: Array<Array<[string, number]>> = [
    [['menu_kopisusu', 2], ['menu_nasgor', 1]],
    [['menu_ricebowl', 1], ['menu_lemontea', 2]],
    [['menu_paket1', 1], ['menu_kentang', 1]],
    [['menu_americano', 2], ['menu_pisang', 1]],
    [['menu_matcha', 1], ['menu_rotibakar', 1], ['menu_ayambakar', 1]],
    [['menu_paket2', 2], ['menu_kopisusu', 1]],
    [['menu_soto', 2], ['menu_latte', 2], ['menu_karage', 1]],
  ];
  const payMethods = ['qris', 'cash', 'qris', 'debit', 'cash'];
  let orderCounter = 1001;

  for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
    const ordersPerDay = dayOffset === 0 ? 4 : 6;
    for (let j = 0; j < ordersPerDay; j++) {
      const hour = [10, 12, 13, 16, 19, 20][j % 6];
      const dt = new Date(now - dayOffset * 86400_000);
      dt.setHours(hour, (j * 17) % 60, 0, 0);
      if (dt.getTime() > now) continue;

      const itemsSpec = samplePairs[(dayOffset + j) % samplePairs.length];
      let subtotal = 0;
      let cogsTotal = 0;
      const oId = uid('ord');

      const itemsRows = itemsSpec.map(([mId, qty]) => {
        const m = menuMap[mId];
        subtotal += m.price * qty;
        cogsTotal += cogsByMenu[mId] * qty;
        return {
          id: uid('oi'),
          orderId: oId,
          menuItemId: mId,
          menuName: m.name,
          unitPrice: m.price,
          unitCogs: cogsByMenu[mId],
          quantity: qty,
          variant: m.variants[0] || '',
          notes: '',
          status: 'active',
          isPaid: true,
        };
      });

      const isDineIn = j % 3 !== 0;
      const tax = Math.round(subtotal * 0.1);
      const service = isDineIn ? Math.round(subtotal * 0.05) : 0;
      const total = subtotal + tax + service;
      const cust = j % 2 === 0 ? custData[(dayOffset + j) % custData.length] : null;
      const method = payMethods[(dayOffset + j) % payMethods.length];

      await db.insert(orders).values({
        id: oId,
        orderNumber: `KK-${orderCounter++}`,
        orderType: isDineIn ? 'dine_in' : 'take_away',
        tableId: isDineIn ? `tbl_${(j % 10) + 1}` : null,
        tableName: isDineIn ? `Meja ${(j % 10) + 1}` : null,
        customerName: cust ? cust.name : isDineIn ? null : 'Pelanggan Take-Away',
        queueNumber: isDineIn ? null : `A-${10 + j}`,
        customerId: cust ? cust.id : null,
        cashierId: userIds.kasir,
        kdsStatus: 'served',
        paymentStatus: 'paid',
        subtotal,
        discountAmount: 0,
        pointsRedeemed: 0,
        taxAmount: tax,
        serviceChargeAmount: service,
        totalAmount: total,
        cogsTotal,
        createdAt: dt,
        updatedAt: dt,
        readyAt: new Date(dt.getTime() + 8 * 60_000),
        paidAt: new Date(dt.getTime() + 15 * 60_000),
      });

      await db.insert(orderItems).values(itemsRows);
      await db.insert(payments).values({
        id: uid('pay'),
        orderId: oId,
        method,
        amount: total,
        cashReceived: method === 'cash' ? Math.ceil(total / 50000) * 50000 : null,
        changeAmount: method === 'cash' ? Math.ceil(total / 50000) * 50000 - total : 0,
        splitLabel: 'Full',
        cashierId: userIds.kasir,
        paidAt: new Date(dt.getTime() + 15 * 60_000),
      });
    }
  }

  // 10. Open 1 active shift untuk kasir & 2 active orders (untuk demo Table Map + KDS)
  const shiftId = uid('shf');
  await db.insert(shifts).values({
    id: shiftId,
    cashierId: userIds.kasir,
    cashierName: 'Nuredy Rahma (Kasir)',
    openingCash: 500000,
    expectedCash: 500000,
    totalSales: 0,
    status: 'open',
    notes: 'Shift Pagi - Kedai Kiry',
  });

  // Active Order 1: Meja 2 (occupied, KDS preparing, sudah 11 menit -> warning kuning)
  const actOrd1 = uid('ord');
  const created1 = new Date(now - 11 * 60_000);
  const sub1 = 22000 * 2 + 28000;
  const tax1 = Math.round(sub1 * 0.1);
  const srv1 = Math.round(sub1 * 0.05);
  await db.insert(orders).values({
    id: actOrd1,
    orderNumber: `KK-${orderCounter++}`,
    orderType: 'dine_in',
    tableId: 'tbl_2',
    tableName: 'Meja 2',
    customerName: 'Andi Wijaya',
    customerId: 'cust_1',
    cashierId: userIds.kasir,
    shiftId,
    kdsStatus: 'preparing',
    paymentStatus: 'unpaid',
    subtotal: sub1,
    taxAmount: tax1,
    serviceChargeAmount: srv1,
    totalAmount: sub1 + tax1 + srv1,
    cogsTotal: cogsByMenu['menu_kopisusu'] * 2 + cogsByMenu['menu_nasgor'],
    createdAt: created1,
    updatedAt: created1,
  });
  await db.insert(orderItems).values([
    {
      id: uid('oi'),
      orderId: actOrd1,
      menuItemId: 'menu_kopisusu',
      menuName: 'Es Kopi Susu Gula Aren',
      unitPrice: 22000,
      unitCogs: cogsByMenu['menu_kopisusu'],
      quantity: 2,
      variant: 'Less Ice',
      notes: 'Gula aren setengah',
      status: 'active',
      isPaid: false,
    },
    {
      id: uid('oi'),
      orderId: actOrd1,
      menuItemId: 'menu_nasgor',
      menuName: 'Nasi Goreng Kiry Spesial',
      unitPrice: 28000,
      unitCogs: cogsByMenu['menu_nasgor'],
      quantity: 1,
      variant: 'Pedas',
      notes: 'Tanpa acar',
      status: 'active',
      isPaid: false,
    },
  ]);
  await db
    .update(tables)
    .set({ status: 'occupied', activeOrderId: actOrd1 })
    .where(eq(tables.id, 'tbl_2'));

  // Active Order 2: Meja 5 (waiting_payment, KDS ready)
  const actOrd2 = uid('ord');
  const created2 = new Date(now - 5 * 60_000);
  const sub2 = 32000 + 26000;
  const tax2 = Math.round(sub2 * 0.1);
  const srv2 = Math.round(sub2 * 0.05);
  await db.insert(orders).values({
    id: actOrd2,
    orderNumber: `KK-${orderCounter++}`,
    orderType: 'dine_in',
    tableId: 'tbl_5',
    tableName: 'Meja 5',
    customerName: 'Siti Rahmawati',
    customerId: 'cust_2',
    cashierId: userIds.kasir,
    shiftId,
    kdsStatus: 'ready',
    paymentStatus: 'unpaid',
    subtotal: sub2,
    taxAmount: tax2,
    serviceChargeAmount: srv2,
    totalAmount: sub2 + tax2 + srv2,
    cogsTotal: cogsByMenu['menu_ricebowl'] + cogsByMenu['menu_matcha'],
    createdAt: created2,
    updatedAt: created2,
    readyAt: new Date(now - 60_000),
  });
  await db.insert(orderItems).values([
    {
      id: uid('oi'),
      orderId: actOrd2,
      menuItemId: 'menu_ricebowl',
      menuName: 'Chicken Katsu Rice Bowl',
      unitPrice: 32000,
      unitCogs: cogsByMenu['menu_ricebowl'],
      quantity: 1,
      variant: 'Teriyaki',
      notes: '',
      status: 'active',
      isPaid: false,
    },
    {
      id: uid('oi'),
      orderId: actOrd2,
      menuItemId: 'menu_matcha',
      menuName: 'Matcha Latte',
      unitPrice: 26000,
      unitCogs: cogsByMenu['menu_matcha'],
      quantity: 1,
      variant: 'Ice',
      notes: 'Less sugar',
      status: 'active',
      isPaid: false,
    },
  ]);
  await db
    .update(tables)
    .set({ status: 'waiting_payment', activeOrderId: actOrd2 })
    .where(eq(tables.id, 'tbl_5'));

  // Stock ledger sample
  await db.insert(stockLedger).values({
    id: uid('sl'),
    ingredientId: 'ing_kopi',
    type: 'restock',
    quantityChange: 500,
    stockBefore: 200,
    stockAfter: 700,
    reason: 'Restock mingguan Kedai Kiry',
    userId: userIds.owner,
  });

  console.log('Seed data Kedai Kiry selesai!');
}
