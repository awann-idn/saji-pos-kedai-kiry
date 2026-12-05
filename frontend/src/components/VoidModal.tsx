import React, { useState } from 'react';
import { ShieldAlert, X, Loader2 } from 'lucide-react';
import { apiFetch } from '../services/api';

interface VoidModalProps {
  orderId: string;
  orderNumber: string;
  orderItemId?: string;
  itemName?: string;
  onClose: () => void;
  onSuccess: () => void;
}

const VOID_REASONS = [
  'Pelanggan membatalkan pesanan',
  'Salah input kasir',
  'Stok bahan habis di dapur',
  'Komplain kualitas / terlalu lama',
];

export const VoidModal: React.FC<VoidModalProps> = ({
  orderId,
  orderNumber,
  orderItemId,
  itemName,
  onClose,
  onSuccess,
}) => {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState(VOID_REASONS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch(`/api/pos/orders/${orderId}/void`, {
        method: 'POST',
        body: JSON.stringify({
          pin,
          reason,
          ...(orderItemId ? { orderItemId } : {}),
        }),
      });
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[#EF4444]/40 rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 text-[#EF4444]">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="text-base font-bold text-[var(--text-main)]">
              Void {itemName ? `Item: ${itemName}` : `Transaksi ${orderNumber}`}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">Alasan Void</label>
            <select
              value={VOID_REASONS.includes(reason) ? reason : 'custom'}
              onChange={(e) => setReason(e.target.value === 'custom' ? '' : e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] mb-2"
            >
              {VOID_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="custom">Tulis alasan lain...</option>
            </select>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Detail alasan void..."
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">
              PIN Owner / Supervisor (Demo: <code className="text-[var(--accent-warm)]">123456</code>)
            </label>
            <input
              type="password"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan 6 digit PIN"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] tracking-widest"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[44px] rounded-xl bg-[#EF4444] hover:bg-red-600 text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Konfirmasi Void
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
