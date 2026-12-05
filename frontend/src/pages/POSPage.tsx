import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  MapPin,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  Send,
  CreditCard,
  Printer,
  ShieldAlert,
  Utensils,
  Coffee,
  Cookie,
  Package,
  Layers,
  X,
} from 'lucide-react';
import type { Category, Customer, DiningTable, MenuItem, Order, SystemSettings } from '../types';
import { apiFetch, readClientCache, writeClientCache } from '../services/api';
import { formatRp } from '../utils/format';
import { EmptyCartIllustration } from '../components/InkdexIllustrations';
import { TableMapModal } from '../components/TableMapModal';
import { PaymentModal } from '../components/PaymentModal';
import { VoidModal } from '../components/VoidModal';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';

interface CartItem {
  key: string;
  menuItem: MenuItem;
  quantity: number;
  variant: string;
  notes: string;
}

interface POSPageProps {
  settings: SystemSettings | null;
  refreshSignal: number;
}

const CAT_ACCENTS: Record<string, string> = {
  makanan: 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-main)]',
  minuman: 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-main)]',
  camilan: 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-main)]',
  paket: 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-main)]',
};

const CAT_ICONS: Record<string, React.FC<{ className?: string }>> = {
  utensils: Utensils,
  coffee: Coffee,
  cookie: Cookie,
  package: Package,
};

interface BootstrapPayload {
  categories: Category[];
  items: MenuItem[];
  tables: DiningTable[];
  orders: Order[];
}

export const POSPage: React.FC<POSPageProps> = ({ settings, refreshSignal }) => {
  const initial = readClientCache<BootstrapPayload>('pos_bootstrap');
  const [categories, setCategories] = useState<Category[]>(initial?.categories || []);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initial?.items || []);
  const [tables, setTables] = useState<DiningTable[]>(initial?.tables || []);
  const [activeOrders, setActiveOrders] = useState<Order[]>(initial?.orders || []);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Draft Order State
  const [orderType, setOrderType] = useState<'dine_in' | 'take_away'>('dine_in');
  const [selectedTable, setSelectedTable] = useState<DiningTable | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Active Order View State (jika klik active order di bottom bar / meja terisi)
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // Member Search
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<Customer[]>([]);
  const [selectedMember, setSelectedMember] = useState<Customer | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);

  // Modals
  const [showTableModal, setShowTableModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [voidTarget, setVoidTarget] = useState<{ orderItemId?: string; itemName?: string } | null>(null);
  const [receiptData, setReceiptData] = useState<{ order: Order; changeAmount: number } | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    try {
      const res = await apiFetch<BootstrapPayload>('/api/pos/bootstrap');
      setCategories(res.categories);
      setMenuItems(res.items);
      setTables(res.tables);
      setActiveOrders(res.orders);
      writeClientCache('pos_bootstrap', res);

      if (viewingOrder) {
        const updated = res.orders.find((o) => o.id === viewingOrder.id);
        setViewingOrder(updated || null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  // Keyboard Shortcuts: F2 fokus search, F8 buka modal bayar, Esc tutup modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F8' && viewingOrder) {
        e.preventDefault();
        setShowPayModal(true);
      } else if (e.key === 'Escape') {
        setShowTableModal(false);
        setShowPayModal(false);
        setVoidTarget(null);
        setReceiptData(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingOrder]);

  useEffect(() => {
    const q = memberQuery.trim();
    if (!q) {
      setMemberResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch<{ customers: Customer[] }>(
          `/api/customers?q=${encodeURIComponent(q)}`
        );
        setMemberResults(res.customers);
      } catch {
        setMemberResults([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [memberQuery]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((m) => {
      const matchCat = selectedCategory === 'all' || m.categoryId === selectedCategory;
      const matchQ = !search.trim() || m.name.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchQ;
    });
  }, [menuItems, selectedCategory, search]);

  const addToCart = (menu: MenuItem) => {
    if (!menu.isAvailable) return;
    setViewingOrder(null);
    const defaultVariant = menu.variants[0] || '';
    const key = `${menu.id}__${defaultVariant}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { key, menuItem: menu, quantity: 1, variant: defaultVariant, notes: '' }];
    });
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const updateCartMeta = (key: string, patch: Partial<Pick<CartItem, 'variant' | 'notes'>>) => {
    setCart((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  // Hitung subtotal, pajak, service charge untuk draft cart
  const draftSummary = useMemo(() => {
    const subtotal = cart.reduce((s, c) => s + c.menuItem.price * c.quantity, 0);
    const pointVal = settings?.pointRedeemValue ?? 500;
    const discount = Math.min(subtotal, pointsToRedeem * pointVal);
    const net = Math.max(0, subtotal - discount);

    const applyTax =
      (settings?.taxEnabled ?? true) &&
      (orderType === 'dine_in' ? settings?.taxApplyDineIn ?? true : settings?.taxApplyTakeAway ?? true);
    const applySvc =
      (settings?.serviceChargeEnabled ?? true) &&
      (orderType === 'dine_in' ? settings?.serviceApplyDineIn ?? true : settings?.serviceApplyTakeAway ?? false);

    const tax = applyTax ? Math.round((net * (settings?.taxRate ?? 10)) / 100) : 0;
    const service = applySvc ? Math.round((net * (settings?.serviceChargeRate ?? 5)) / 100) : 0;
    return { subtotal, discount, tax, service, total: net + tax + service };
  }, [cart, pointsToRedeem, settings, orderType]);

  const handleCreateOrder = async () => {
    if (cart.length === 0) return;
    if (orderType === 'dine_in' && !selectedTable) {
      setShowTableModal(true);
      notify('err', 'Pilih meja terlebih dahulu untuk Dine-in');
      return;
    }
    if (orderType === 'take_away' && !customerNameInput.trim()) {
      notify('err', 'Masukkan nama pelanggan untuk Take-away');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ orderId: string; orderNumber: string }>('/api/pos/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          tableId: orderType === 'dine_in' ? selectedTable?.id : null,
          customerName: orderType === 'take_away' ? customerNameInput.trim() : selectedMember?.name || null,
          customerId: selectedMember?.id || null,
          pointsToRedeem,
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
            variant: c.variant,
            notes: c.notes,
          })),
        }),
      });
      setCart([]);
      setSelectedTable(null);
      setCustomerNameInput('');
      setSelectedMember(null);
      setPointsToRedeem(0);
      await loadData();
      const created = await apiFetch<{ order: Order }>(`/api/pos/orders/${res.orderId}`);
      setViewingOrder(created.order);
      notify('ok', `Order ${res.orderNumber} terkirim ke dapur!`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const openOrderById = async (orderId: string) => {
    try {
      const res = await apiFetch<{ order: Order }>(`/api/pos/orders/${orderId}`);
      setViewingOrder(res.order);
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden">
      {/* Kolom Tengah: Search, Kategori, Grid Menu, Active Orders Bar */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden p-4 md:p-5 gap-4">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari menu... (F2)"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-warm)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setOrderType('dine_in');
                  setViewingOrder(null);
                }}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  orderType === 'dine_in' ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)]' : 'text-[var(--text-muted)]'
                }`}
              >
                Dine-in
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType('take_away');
                  setViewingOrder(null);
                }}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  orderType === 'take_away' ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)]' : 'text-[var(--text-muted)]'
                }`}
              >
                Take-away
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowTableModal(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] text-xs font-semibold text-[var(--text-main)] flex items-center gap-2 cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[var(--accent-warm)]" />
              {selectedTable ? selectedTable.name : 'Denah Meja'}
            </button>
          </div>
        </div>

        {/* Category Cards (terinspirasi referensi CosyPOS dengan nuansa dark-warm) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer min-h-[74px] flex flex-col justify-between ${
              selectedCategory === 'all'
                ? 'bg-[var(--bg-elevated)] border-[var(--accent-warm)] text-[var(--text-main)] ring-1 ring-[var(--accent-warm)]'
                : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--accent-warm)]'
            }`}
          >
            <Layers className="w-4 h-4 text-[var(--accent-warm)]" />
            <div>
              <div className="text-sm font-bold text-[var(--text-main)]">Semua Menu</div>
              <div className="text-[11px] text-[var(--text-muted)]">{menuItems.length} item</div>
            </div>
          </button>

          {categories.map((cat) => {
            const Icon = CAT_ICONS[cat.icon] || Utensils;
            const countItems = menuItems.filter((m) => m.categoryId === cat.id).length;
            const accent = CAT_ACCENTS[cat.slug] || 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-main)]';
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer min-h-[74px] flex flex-col justify-between ${accent} ${
                  active ? 'bg-[var(--bg-elevated)] border-[var(--accent-warm)] ring-1 ring-[var(--accent-warm)]' : 'hover:border-[var(--accent-warm)]'
                }`}
              >
                <Icon className="w-4 h-4 text-[var(--accent-warm)]" />
                <div>
                  <div className="text-sm font-bold text-[var(--text-main)]">{cat.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{countItems} menu</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Menu Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredMenu.map((item) => {
              const inCartQty = cart
                .filter((c) => c.menuItem.id === item.id)
                .reduce((s, c) => s + c.quantity, 0);
              return (
                <div
                  key={item.id}
                  onClick={() => addToCart(item)}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between min-h-[132px] transition relative overflow-hidden ${
                    !item.isAvailable
                      ? 'bg-[var(--bg-card)]/50 border-[var(--border-subtle)] opacity-50 cursor-not-allowed'
                      : inCartQty > 0
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent-warm)] cursor-pointer'
                        : 'bg-[var(--bg-card)] border-[var(--border-subtle)] hover:border-[var(--accent-warm)]/60 cursor-pointer'
                  }`}
                >
                  <div className="border-l-2 border-[var(--accent-warm)] pl-2.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)] mb-1">
                      <span className="uppercase tracking-wider">
                        {item.prepStation === 'bar' ? 'Barista' : 'Kitchen'}
                      </span>
                      {!item.isAvailable && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/20 text-[#EF4444] font-semibold">
                          Sold Out
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--text-main)] leading-snug line-clamp-2">
                      {item.name}
                    </h4>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2">
                    <span className="text-sm font-bold text-[var(--accent-warm)] tabular-nums">
                      {formatRp(item.price)}
                    </span>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {inCartQty > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const first = cart.find((c) => c.menuItem.id === item.id);
                              if (first) updateCartQty(first.key, -1);
                            }}
                            className="w-9 h-9 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-main)] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold tabular-nums">
                            {inCartQty}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={!item.isAvailable}
                        onClick={() => addToCart(item)}
                        className="w-9 h-9 rounded-lg bg-[var(--accent-warm)]/20 border border-[var(--accent-warm)]/40 text-[var(--accent-warm)] flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Active Orders Bar (ala CosyPOS) */}
        <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-2.5 flex items-center gap-2.5 overflow-x-auto">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] px-2 shrink-0">
            Pesanan Aktif ({activeOrders.length})
          </span>
          {activeOrders.length === 0 && (
            <span className="text-xs text-[var(--text-muted)]">Belum ada pesanan aktif</span>
          )}
          {activeOrders.map((ord) => {
            const isSelected = viewingOrder?.id === ord.id;
            const kdsBadge =
              ord.kdsStatus === 'ready'
                ? 'bg-[#22C55E]/20 text-[#22C55E]'
                : ord.kdsStatus === 'preparing'
                  ? 'bg-[#EAB308]/20 text-[#EAB308]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-main)]';
            return (
              <button
                key={ord.id}
                type="button"
                onClick={() => setViewingOrder(ord)}
                className={`shrink-0 px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition ${
                  isSelected
                    ? 'bg-[var(--accent-warm)]/15 border-[var(--accent-warm)]'
                    : 'bg-[var(--bg-app)] border-[var(--border-subtle)] hover:border-[var(--accent-warm)]/50'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-warm)]/20 text-[var(--accent-warm)] font-bold text-xs flex items-center justify-center">
                  {ord.tableName ? ord.tableName.replace('Meja ', 'M') : ord.queueNumber || 'TA'}
                </span>
                <div>
                  <div className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                    {ord.customerName || ord.tableName || ord.orderNumber}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${kdsBadge}`}>
                      {ord.kdsStatus}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {ord.orderNumber} • {formatRp(ord.remainingAmount ?? ord.totalAmount)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Kolom Kanan: Cart / Active Order Checkout (Drawer di mobile, panel tetap di lg+) */}
      <div
        className={`${
          mobileCartOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
        } lg:static lg:flex lg:w-[370px] bg-[var(--bg-card)] border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] flex-col h-full shrink-0`}
      >
        {/* Header Panel Kanan */}
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--text-main)]">
              {viewingOrder
                ? viewingOrder.tableName || `Take-away ${viewingOrder.queueNumber || ''}`
                : orderType === 'dine_in'
                  ? selectedTable?.name || 'Pilih Meja (Dine-in)'
                  : 'Pesanan Take-away'}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {viewingOrder
                ? `${viewingOrder.orderNumber} • Status: ${viewingOrder.kdsStatus.toUpperCase()}`
                : selectedMember
                  ? `Member: ${selectedMember.name} (${selectedMember.points} poin)`
                  : 'Pesanan Baru'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {viewingOrder && (
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs text-[var(--accent-warm)] cursor-pointer"
              >
                + Order Baru
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="lg:hidden p-2 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Take-away Customer Name / Member Lookup (untuk draft baru) */}
        {!viewingOrder && (
          <div className="p-3 border-b border-[var(--border-subtle)] space-y-2 bg-[var(--bg-sidebar)]">
            {orderType === 'take_away' && (
              <input
                value={customerNameInput}
                onChange={(e) => setCustomerNameInput(e.target.value)}
                placeholder="Nama pelanggan Take-away (wajib)..."
                className="w-full min-h-[40px] px-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
              />
            )}

            <div className="relative">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <input
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Cari member (nama / WhatsApp)..."
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                />
              </div>
              {memberResults.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-[var(--bg-app)] border border-[var(--border-subtle)] rounded-xl shadow-xl max-h-40 overflow-y-auto">
                  {memberResults.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedMember(c);
                        setMemberQuery('');
                        setMemberResults([]);
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[var(--bg-card)] flex justify-between cursor-pointer"
                    >
                      <span className="text-[var(--text-main)] font-medium">{c.name}</span>
                      <span className="text-[var(--accent-warm)]">
                        {c.tier} • {c.points} pts
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedMember && selectedMember.points > 0 && (
              <div className="flex items-center justify-between text-xs bg-[var(--accent-warm)]/10 border border-[var(--accent-warm)]/30 rounded-lg px-2.5 py-1.5">
                <span className="text-[var(--accent-warm)]">
                  Tukar poin ({selectedMember.points} tersedia)
                </span>
                <input
                  type="number"
                  min={0}
                  max={selectedMember.points}
                  value={pointsToRedeem}
                  onChange={(e) =>
                    setPointsToRedeem(
                      Math.min(selectedMember.points, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-16 px-2 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--border-subtle)] text-right text-[var(--text-main)]"
                />
              </div>
            )}
          </div>
        )}

        {/* Daftar Item */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {viewingOrder ? (
            (viewingOrder.items || []).map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-xl border ${
                  item.status === 'void'
                    ? 'bg-[var(--bg-app)]/50 border-[#EF4444]/30 opacity-50 line-through'
                    : 'bg-[var(--bg-app)] border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-main)]">
                    {item.quantity}x {item.menuName}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--accent-warm)] tabular-nums">
                      {formatRp(item.unitPrice * item.quantity)}
                    </span>
                    {item.status === 'active' && !item.isPaid && (
                      <button
                        type="button"
                        title="Void item (PIN)"
                        onClick={() => setVoidTarget({ orderItemId: item.id, itemName: item.menuName })}
                        className="text-[var(--text-muted)] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {(item.variant || item.notes) && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    {[item.variant, item.notes].filter(Boolean).join(' • ')}
                  </p>
                )}
              </div>
            ))
          ) : cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] text-xs gap-2 py-8">
              <EmptyCartIllustration />
              <span>Pilih menu di sebelah kiri untuk mulai mencatat</span>
            </div>
          ) : (
            cart.map((c) => (
              <div key={c.key} className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-main)]">
                    {c.menuItem.name} <span className="text-[var(--text-muted)]">x{c.quantity}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--accent-warm)] tabular-nums">
                      {formatRp(c.menuItem.price * c.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.key, -c.quantity)}
                      className="text-[var(--text-muted)] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  {c.menuItem.variants.length > 0 && (
                    <select
                      value={c.variant}
                      onChange={(e) => updateCartMeta(c.key, { variant: e.target.value })}
                      className="px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-main)]"
                    >
                      {c.menuItem.variants.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    value={c.notes}
                    onChange={(e) => updateCartMeta(c.key, { notes: e.target.value })}
                    placeholder="Catatan (less ice, pedas)..."
                    className="flex-1 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-main)]"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Summary & CTA */}
        <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-3">
          {toast && (
            <div
              className={`p-2.5 rounded-xl text-xs font-medium border ${
                toast.type === 'ok'
                  ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                  : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
              }`}
            >
              {toast.text}
            </div>
          )}

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-[var(--text-muted)]">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatRp(viewingOrder ? viewingOrder.subtotal : draftSummary.subtotal)}
              </span>
            </div>
            {(viewingOrder ? viewingOrder.discountAmount : draftSummary.discount) > 0 && (
              <div className="flex justify-between text-[#22C55E]">
                <span>Diskon Poin</span>
                <span className="tabular-nums">
                  -{formatRp(viewingOrder ? viewingOrder.discountAmount : draftSummary.discount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[var(--text-muted)]">
              <span>Service Charge ({settings?.serviceChargeRate ?? 5}%)</span>
              <span className="tabular-nums">
                {formatRp(viewingOrder ? viewingOrder.serviceChargeAmount : draftSummary.service)}
              </span>
            </div>
            <div className="flex justify-between text-[var(--text-muted)]">
              <span>PB1 / Pajak ({settings?.taxRate ?? 10}%)</span>
              <span className="tabular-nums">
                {formatRp(viewingOrder ? viewingOrder.taxAmount : draftSummary.tax)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-[var(--text-main)] pt-2 border-t border-[var(--border-subtle)]">
              <span>Total</span>
              <span className="text-[var(--accent-cta)] tabular-nums">
                {formatRp(
                  viewingOrder
                    ? viewingOrder.remainingAmount ?? viewingOrder.totalAmount
                    : draftSummary.total
                )}
              </span>
            </div>
          </div>

          {viewingOrder ? (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget({})}
                className="min-h-[46px] rounded-xl bg-[var(--bg-app)] border border-[#EF4444]/40 text-[#EF4444] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> Void
              </button>
              <button
                type="button"
                onClick={() => setReceiptData({ order: viewingOrder, changeAmount: 0 })}
                className="min-h-[46px] rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Struk
              </button>
              <button
                type="button"
                onClick={() => setShowPayModal(true)}
                className="min-h-[46px] rounded-xl bg-[var(--accent-cta)] hover:bg-[#ff571a] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" /> Bayar (F8)
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCreateOrder}
              className="w-full min-h-[48px] rounded-xl bg-[var(--accent-cta)] hover:bg-[#ff571a] disabled:opacity-40 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Mengirim...' : 'Kirim ke Dapur'}
            </button>
          )}
        </div>
      </div>

      {/* Floating Cart Button khusus Mobile (< lg) */}
      {!mobileCartOpen && (
        <div className="lg:hidden p-3 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {viewingOrder
                ? `Tagihan ${viewingOrder.orderNumber}`
                : `${cart.reduce((s, c) => s + c.quantity, 0)} item di keranjang`}
            </div>
            <div className="text-sm font-bold text-[var(--accent-cta)] tabular-nums">
              {formatRp(
                viewingOrder
                  ? viewingOrder.remainingAmount ?? viewingOrder.totalAmount
                  : draftSummary.total
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--accent-cta)] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            {viewingOrder ? 'Lihat Tagihan' : 'Buka Keranjang'}
          </button>
        </div>
      )}

      {/* Modals */}
      {showTableModal && (
        <TableMapModal
          tables={tables}
          selectedTableId={selectedTable?.id || null}
          onSelectEmptyTable={(t) => {
            setOrderType('dine_in');
            setSelectedTable(t);
            setViewingOrder(null);
          }}
          onOpenActiveOrder={openOrderById}
          onRefresh={loadData}
          onClose={() => setShowTableModal(false)}
        />
      )}

      {showPayModal && viewingOrder && (
        <PaymentModal
          order={viewingOrder}
          onClose={() => setShowPayModal(false)}
          onPaid={async (res) => {
            setShowPayModal(false);
            const paidOrder = viewingOrder;
            await loadData();
            if (res.paymentStatus === 'paid') {
              setViewingOrder(null);
              setReceiptData({ order: paidOrder, changeAmount: res.changeTotal });
            }
            if (res.lowStockAlerts.length > 0) {
              notify('err', `Stok menipis: ${res.lowStockAlerts.join(', ')}`);
            } else {
              notify('ok', 'Pembayaran berhasil dicatat!');
            }
          }}
        />
      )}

      {voidTarget && viewingOrder && (
        <VoidModal
          orderId={viewingOrder.id}
          orderNumber={viewingOrder.orderNumber}
          orderItemId={voidTarget.orderItemId}
          itemName={voidTarget.itemName}
          onClose={() => setVoidTarget(null)}
          onSuccess={async () => {
            setVoidTarget(null);
            await loadData();
            notify('ok', 'Void berhasil dicatat ke audit log');
          }}
        />
      )}

      {receiptData && (
        <ReceiptPreviewModal
          order={receiptData.order}
          settings={settings}
          changeAmount={receiptData.changeAmount}
          onClose={() => setReceiptData(null)}
        />
      )}
    </div>
  );
};
