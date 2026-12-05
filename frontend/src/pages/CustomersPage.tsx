import React, { useEffect, useState } from 'react';
import { Search, UserPlus, Users } from 'lucide-react';
import type { Customer, Order } from '../types';
import { apiFetch } from '../services/api';
import { formatDateTime, formatRp } from '../utils/format';
import { CustomerLoyaltyIllustration } from '../components/InkdexIllustrations';

export const CustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{
    customer: Customer;
    favoriteMenu: string;
    orders: Order[];
  } | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');

  const load = async (q = query) => {
    const res = await apiFetch<{ customers: Customer[] }>(
      `/api/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    );
    setCustomers(res.customers);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetail = async (id: string) => {
    const res = await apiFetch<{ customer: Customer; favoriteMenu: string; orders: Order[] }>(
      `/api/customers/${id}`
    );
    setSelected(res);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/customers', {
        method: 'POST',
        body: JSON.stringify({ name, phone }),
      });
      setName('');
      setPhone('');
      setShowAdd(false);
      load('');
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const tierStyle = (tier: string) =>
    tier === 'Gold'
      ? 'bg-[var(--accent-warm)]/20 text-[var(--accent-warm)] border-[var(--accent-warm)]/40'
      : tier === 'Silver'
        ? 'bg-neutral-400/15 text-[var(--text-main)] border-neutral-400/30'
        : 'bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-subtle)]';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-4 md:p-6 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <Users className="w-5 h-5 text-[var(--accent-warm)]" />
            Pelanggan & Loyalty Kedai Kiry
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Rp10.000 = 1 poin • Tier otomatis: Regular, Silver (&ge; Rp400rb), Gold (&ge; Rp1jt)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                load(e.target.value);
              }}
              placeholder="Cari nama atau WhatsApp..."
              className="min-h-[42px] pl-9 pr-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
            />
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-cta)] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Member Baru
          </button>
        </div>
      </div>

      <div className="flex-1 grid md:grid-cols-3 gap-4 overflow-hidden">
        <div className="md:col-span-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)] border-b border-[var(--border-subtle)] sticky top-0">
              <tr>
                <th className="p-3.5">Pelanggan</th>
                <th className="p-3.5">WhatsApp</th>
                <th className="p-3.5">Tier</th>
                <th className="p-3.5">Poin</th>
                <th className="p-3.5">Kunjungan</th>
                <th className="p-3.5 text-right">Total Belanja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333333]">
              {customers.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => openDetail(c.id)}
                  className="hover:bg-white/[0.03] cursor-pointer"
                >
                  <td className="p-3.5 font-semibold text-[var(--text-main)]">{c.name}</td>
                  <td className="p-3.5 text-[var(--text-muted)]">{c.phone}</td>
                  <td className="p-3.5">
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${tierStyle(c.tier)}`}>
                      {c.tier}
                    </span>
                  </td>
                  <td className="p-3.5 font-bold text-[var(--accent-warm)] tabular-nums">{c.points} pts</td>
                  <td className="p-3.5 tabular-nums text-[var(--text-main)]">{c.visitCount}x</td>
                  <td className="p-3.5 text-right font-semibold text-[var(--text-main)] tabular-nums">
                    {formatRp(c.totalSpent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-5 overflow-y-auto">
          {!selected ? (
            <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] text-xs gap-2">
              <CustomerLoyaltyIllustration />
              <span>Pilih pelanggan untuk lihat riwayat & menu favorit</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-lg font-bold text-[var(--text-main)]">{selected.customer.name}</div>
                <div className="text-xs text-[var(--text-muted)]">{selected.customer.phone}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
                  <div className="text-[var(--text-muted)]">Poin Aktif</div>
                  <div className="text-base font-bold text-[var(--accent-warm)]">{selected.customer.points}</div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
                  <div className="text-[var(--text-muted)]">Menu Favorit</div>
                  <div className="text-xs font-bold text-[var(--text-main)] truncate">{selected.favoriteMenu}</div>
                </div>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[var(--text-muted)] mb-2">Riwayat Transaksi</h4>
                <div className="space-y-2">
                  {selected.orders.map((o) => (
                    <div
                      key={o.id}
                      className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--text-main)]">{o.orderNumber}</div>
                        <div className="text-[var(--text-muted)]">{formatDateTime(o.createdAt)}</div>
                      </div>
                      <div className="font-bold text-[#22C55E] tabular-nums">
                        {formatRp(o.totalAmount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdd}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-sm p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-main)]">Daftar Member Baru</h3>
            {err && <div className="text-xs text-[#EF4444]">{err}</div>}
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
            />
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Nomor WhatsApp (08...)"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--bg-app)] text-xs text-[var(--text-main)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-xs font-bold text-white cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
