import React, { useEffect, useState } from 'react';
import { Clock, ChefHat, UtensilsCrossed } from 'lucide-react';
import type { MenuItem, Order, UserRole } from '../types';
import { apiFetch } from '../services/api';
import { formatTime } from '../utils/format';
import { KitchenReadyIllustration } from '../components/InkdexIllustrations';

interface KdsPageProps {
  role: UserRole;
  refreshSignal: number;
}

const NEXT_STATUS: Record<string, { next: string; label: string; color: string }> = {
  pending: { next: 'preparing', label: 'Mulai Masak / Racik', color: 'bg-[#EAB308] text-black' },
  preparing: { next: 'ready', label: 'Tandai Ready', color: 'bg-[#22C55E] text-black' },
  ready: { next: 'served', label: 'Sudah Disajikan', color: 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)]' },
};

export const KdsPage: React.FC<KdsPageProps> = ({ role, refreshSignal }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [sla, setSla] = useState({ warnMinutes: 10, criticalMinutes: 15 });
  const [now, setNow] = useState(Date.now());
  const [showSoldOutPanel, setShowSoldOutPanel] = useState(false);

  const load = async () => {
    try {
      const [kRes, mRes] = await Promise.all([
        apiFetch<{ sla: { warnMinutes: number; criticalMinutes: number }; orders: Order[] }>(
          '/api/kds/orders'
        ),
        apiFetch<{ items: MenuItem[] }>('/api/pos/menu'),
      ]);
      setOrders(kRes.orders);
      setSla(kRes.sla);
      setMenus(mRes.items);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    load();
  }, [refreshSignal]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const advanceStatus = async (orderId: string, nextStatus: string) => {
    await apiFetch(`/api/kds/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ kdsStatus: nextStatus }),
    });
    load();
  };

  const toggleMenuAvailability = async (menu: MenuItem) => {
    await apiFetch(`/api/kds/menu/${menu.id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !menu.isAvailable }),
    });
    load();
  };

  const canToggleMenu = role === 'dapur' || role === 'owner';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-4 md:p-6 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-[var(--accent-cta)]" />
            Layar Dapur (KDS)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Target SLA: Kuning &gt; {sla.warnMinutes} mnt • Merah &gt; {sla.criticalMinutes} mnt • Antrean aktif: {orders.length}
          </p>
        </div>

        {canToggleMenu && (
          <button
            onClick={() => setShowSoldOutPanel((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] text-xs font-semibold text-[var(--text-main)] flex items-center gap-2 cursor-pointer"
          >
            <UtensilsCrossed className="w-4 h-4 text-[var(--accent-warm)]" />
            {showSoldOutPanel ? 'Tutup Ketersediaan Menu' : 'Atur Sold Out Menu'}
          </button>
        )}
      </div>

      {showSoldOutPanel && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 max-h-56 overflow-y-auto">
          <h4 className="text-xs font-semibold text-[var(--accent-warm)] mb-3">
            Klik menu untuk mengubah status Available / Sold Out (real-time ke Kasir)
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {menus.map((m) => (
              <button
                key={m.id}
                onClick={() => toggleMenuAvailability(m)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between cursor-pointer ${
                  m.isAvailable
                    ? 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-white'
                    : 'bg-[#EF4444]/15 border-[#EF4444]/50 text-[#EF4444]'
                }`}
              >
                <span className="truncate pr-2">{m.name}</span>
                <span className="font-bold shrink-0">{m.isAvailable ? 'Ready' : 'Habis'}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Grid Kartu Tiket Pesanan */}
      <div className="flex-1 overflow-y-auto">
        {orders.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] gap-2">
            <KitchenReadyIllustration />
            <p className="text-sm">Semua pesanan dapur sudah selesai!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {orders.map((ord) => {
              const elapsedSec = Math.max(0, Math.floor((now - new Date(ord.createdAt).getTime()) / 1000));
              const elapsedMin = Math.floor(elapsedSec / 60);
              const remSec = elapsedSec % 60;

              const headerColor =
                elapsedMin >= sla.criticalMinutes
                  ? 'bg-[#EF4444] text-white'
                  : elapsedMin >= sla.warnMinutes
                    ? 'bg-[#EAB308] text-black'
                    : ord.kdsStatus === 'ready'
                      ? 'bg-[#22C55E] text-black'
                      : 'bg-[var(--bg-elevated)] text-white';

              const action = NEXT_STATUS[ord.kdsStatus];

              return (
                <div
                  key={ord.id}
                  className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden flex flex-col justify-between shadow-lg"
                >
                  <div>
                    {/* Header SLA */}
                    <div className={`px-4 py-3 flex items-center justify-between ${headerColor}`}>
                      <div>
                        <div className="font-bold text-sm">
                          {ord.tableName || `Antrean ${ord.queueNumber || '-'}`} • {ord.orderNumber}
                        </div>
                        <div className="text-[11px] opacity-85">
                          {ord.orderType === 'dine_in' ? 'Dine-in' : 'Take-away'} • Masuk {formatTime(ord.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 font-mono font-bold text-sm tabular-nums">
                        <Clock className="w-4 h-4" />
                        {String(elapsedMin).padStart(2, '0')}:{String(remSec).padStart(2, '0')}
                      </div>
                    </div>

                    {/* Items */}
                    <div className="p-4 space-y-2.5">
                      {(ord.items || []).map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-[var(--text-main)]">
                              {item.quantity}x {item.menuName}
                            </span>
                            {item.variant && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--accent-warm)]/15 text-[var(--accent-warm)]">
                                {item.variant}
                              </span>
                            )}
                          </div>
                          {item.notes && (
                            <p className="text-xs text-[var(--accent-cta)] font-medium mt-1">
                              Catatan: {item.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {action && (
                    <div className="p-3 border-t border-[var(--border-subtle)]">
                      <button
                        onClick={() => advanceStatus(ord.id, action.next)}
                        className={`w-full min-h-[46px] rounded-xl font-bold text-sm cursor-pointer transition hover:opacity-90 ${action.color}`}
                      >
                        {action.label}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
