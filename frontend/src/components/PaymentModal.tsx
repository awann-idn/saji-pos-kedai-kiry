import React, { useMemo, useState } from 'react';
import { Banknote, CreditCard, QrCode, Split, X, Loader2 } from 'lucide-react';
import type { Order } from '../types';
import { formatRp } from '../utils/format';
import { apiFetch } from '../services/api';

interface PaymentModalProps {
  order: Order;
  onClose: () => void;
  onPaid: (res: { paymentStatus: string; changeTotal: number; lowStockAlerts: string[] }) => void;
}

type PayMethod = 'cash' | 'qris' | 'debit' | 'credit';

export const PaymentModal: React.FC<PaymentModalProps> = ({ order, onClose, onPaid }) => {
  const remaining = order.remainingAmount ?? order.totalAmount;
  const activeItems = (order.items || []).filter((i) => i.status === 'active' && !i.isPaid);

  const [mode, setMode] = useState<'full' | 'split_equal' | 'split_item'>('full');
  const [splitParts, setSplitParts] = useState(2);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [method, setMethod] = useState<PayMethod>('cash');
  const [cashReceived, setCashReceived] = useState<string>(String(remaining));
  const [splitSecondMethod, setSplitSecondMethod] = useState<PayMethod | ''>('');
  const [secondMethodAmount, setSecondMethodAmount] = useState<string>('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const dueAmount = useMemo(() => {
    if (mode === 'split_equal') return Math.min(remaining, Math.ceil(order.totalAmount / splitParts));
    if (mode === 'split_item') {
      const sel = activeItems.filter((i) => selectedItemIds.includes(i.id));
      const selSub = sel.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const ratio = order.subtotal > 0 ? selSub / order.subtotal : 0;
      return Math.min(remaining, Math.round(order.totalAmount * ratio));
    }
    return remaining;
  }, [mode, splitParts, selectedItemIds, activeItems, order, remaining]);

  const secondAmt = splitSecondMethod ? Math.max(0, Number(secondMethodAmount) || 0) : 0;
  const firstAmt = Math.max(0, dueAmount - secondAmt);
  const cashNum = Number(cashReceived) || 0;
  const changeAmount = method === 'cash' ? Math.max(0, cashNum - firstAmt) : 0;

  const handlePay = async () => {
    if (dueAmount <= 0) {
      setError('Pilih minimal 1 item untuk dibayar');
      return;
    }
    if (method === 'cash' && cashNum < firstAmt) {
      setError('Uang tunai diterima kurang dari nominal tagihan');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const paymentsPayload: Array<{ method: PayMethod; amount: number; cashReceived?: number }> = [];
      if (firstAmt > 0) {
        paymentsPayload.push({
          method,
          amount: firstAmt,
          ...(method === 'cash' ? { cashReceived: cashNum } : {}),
        });
      }
      if (splitSecondMethod && secondAmt > 0) {
        paymentsPayload.push({
          method: splitSecondMethod,
          amount: secondAmt,
        });
      }

      const res = await apiFetch<{
        paymentStatus: string;
        changeTotal: number;
        lowStockAlerts: string[];
      }>(`/api/pos/orders/${order.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          ...(mode === 'split_equal' ? { splitParts } : {}),
          ...(mode === 'split_item' ? { itemIds: selectedItemIds } : {}),
          payments: paymentsPayload,
        }),
      });
      onPaid(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const quickCashValues = [dueAmount, 50000, 100000, 150000, 200000].filter(
    (v, idx, arr) => v >= firstAmt && arr.indexOf(v) === idx
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-[var(--text-main)]">Pembayaran {order.orderNumber}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {order.tableName || order.customerName} • Sisa tagihan: {formatRp(remaining)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Split Bill */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { id: 'full', label: 'Bayar Penuh' },
            { id: 'split_equal', label: 'Bagi Rata' },
            { id: 'split_item', label: 'Pilih Item' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id as typeof mode)}
              className={`min-h-[44px] rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === m.id
                  ? 'bg-[var(--accent-warm)]/20 border-[var(--accent-warm)] text-[var(--accent-warm)]'
                  : 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-main)]'
              }`}
            >
              {m.id !== 'full' && <Split className="w-3.5 h-3.5" />}
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'split_equal' && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-between">
            <span className="text-xs text-[var(--text-main)]">Dibagi berapa orang?</span>
            <div className="flex items-center gap-2">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setSplitParts(n)}
                  className={`w-9 h-9 rounded-lg text-xs font-bold cursor-pointer ${
                    splitParts === n ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)]' : 'bg-[var(--bg-card)] text-[var(--text-main)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'split_item' && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] max-h-40 overflow-y-auto space-y-2">
            {activeItems.map((item) => {
              const checked = selectedItemIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className="flex items-center justify-between text-xs text-[var(--text-main)] cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedItemIds((prev) =>
                          e.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)
                        )
                      }
                      className="accent-[#D4A373] w-4 h-4"
                    />
                    <span>
                      {item.quantity}x {item.menuName}
                    </span>
                  </div>
                  <span className="tabular-nums">{formatRp(item.unitPrice * item.quantity)}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* Tagihan Sekarang */}
        <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] mb-4 flex items-center justify-between">
          <span className="text-sm text-[var(--text-muted)]">Nominal Dibayar Sekarang</span>
          <span className="text-2xl font-bold text-[var(--accent-cta)] tabular-nums">{formatRp(dueAmount)}</span>
        </div>

        {/* Metode Utama */}
        <div className="grid grid-cols-4 gap-2 mb-4">
          {[
            { id: 'cash', label: 'Tunai', icon: Banknote },
            { id: 'qris', label: 'QRIS', icon: QrCode },
            { id: 'debit', label: 'Debit', icon: CreditCard },
            { id: 'credit', label: 'Kredit', icon: CreditCard },
          ].map((pm) => {
            const Icon = pm.icon;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => {
                  setMethod(pm.id as PayMethod);
                  if (pm.id === 'cash') setCashReceived(String(firstAmt));
                }}
                className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer transition ${
                  method === pm.id
                    ? 'bg-[var(--accent-cta)]/15 border-[var(--accent-cta)] text-[var(--accent-cta)]'
                    : 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-main)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {pm.label}
              </button>
            );
          })}
        </div>

        {/* Split Payment (Kombinasi 2 metode) */}
        <div className="mb-4 p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">Split Payment (Opsional)</span>
            {splitSecondMethod && (
              <button
                type="button"
                onClick={() => {
                  setSplitSecondMethod('');
                  setSecondMethodAmount('0');
                }}
                className="text-[11px] text-[#EF4444] cursor-pointer"
              >
                Hapus
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={splitSecondMethod}
              onChange={(e) => setSplitSecondMethod(e.target.value as PayMethod | '')}
              className="min-h-[40px] px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
            >
              <option value="">-- Tambah Metode ke-2 --</option>
              <option value="qris">QRIS</option>
              <option value="debit">Debit</option>
              <option value="credit">Kredit</option>
              <option value="cash">Tunai</option>
            </select>
            <input
              type="number"
              disabled={!splitSecondMethod}
              value={secondMethodAmount}
              onChange={(e) => setSecondMethodAmount(e.target.value)}
              placeholder="Nominal metode ke-2"
              className="min-h-[40px] px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] disabled:opacity-40"
            />
          </div>
        </div>

        {method === 'cash' && (
          <div className="mb-4 space-y-2">
            <label className="block text-xs text-[var(--text-muted)]">Uang Tunai Diterima</label>
            <input
              type="number"
              value={cashReceived}
              onChange={(e) => setCashReceived(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-base font-bold text-[var(--text-main)] tabular-nums"
            />
            <div className="flex flex-wrap gap-2">
              {quickCashValues.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCashReceived(String(v))}
                  className="px-3 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] text-xs text-[var(--text-main)] cursor-pointer"
                >
                  {formatRp(v)}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-sm pt-1">
              <span className="text-[var(--text-muted)]">Kembalian</span>
              <span className="font-bold text-[#22C55E] tabular-nums">{formatRp(changeAmount)}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-3 p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handlePay}
          className="w-full min-h-[48px] rounded-xl bg-[var(--accent-cta)] hover:bg-[#ff571a] disabled:opacity-60 font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          Konfirmasi Pembayaran
        </button>
      </div>
    </div>
  );
};
