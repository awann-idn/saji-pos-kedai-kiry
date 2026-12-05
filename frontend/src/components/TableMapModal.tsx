import React, { useState } from 'react';
import { ArrowRightLeft, Merge, Users, X } from 'lucide-react';
import type { DiningTable } from '../types';
import { formatRp } from '../utils/format';
import { apiFetch } from '../services/api';

interface TableMapModalProps {
  tables: DiningTable[];
  selectedTableId: string | null;
  onSelectEmptyTable: (table: DiningTable) => void;
  onOpenActiveOrder: (orderId: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

export const TableMapModal: React.FC<TableMapModalProps> = ({
  tables,
  selectedTableId,
  onSelectEmptyTable,
  onOpenActiveOrder,
  onRefresh,
  onClose,
}) => {
  const [actionMode, setActionMode] = useState<'select' | 'move' | 'merge'>('select');
  const [sourceTable, setSourceTable] = useState<DiningTable | null>(null);
  const [msg, setMsg] = useState('');

  const handleTableClick = async (tbl: DiningTable) => {
    setMsg('');
    if (actionMode === 'select') {
      if (tbl.status === 'empty') {
        onSelectEmptyTable(tbl);
        onClose();
      } else if (tbl.activeOrderId) {
        onOpenActiveOrder(tbl.activeOrderId);
        onClose();
      }
      return;
    }

    if (!sourceTable) {
      if (!tbl.activeOrderId) {
        setMsg('Pilih meja yang sedang terisi sebagai meja asal.');
        return;
      }
      setSourceTable(tbl);
      return;
    }

    try {
      if (actionMode === 'move') {
        const res = await apiFetch<{ message: string }>('/api/pos/tables/move', {
          method: 'POST',
          body: JSON.stringify({ fromTableId: sourceTable.id, toTableId: tbl.id }),
        });
        setMsg(res.message);
      } else {
        const res = await apiFetch<{ message: string }>('/api/pos/tables/merge', {
          method: 'POST',
          body: JSON.stringify({ sourceTableId: sourceTable.id, targetTableId: tbl.id }),
        });
        setMsg(res.message);
      }
      setSourceTable(null);
      setActionMode('select');
      onRefresh();
    } catch (err) {
      setMsg((err as Error).message);
      setSourceTable(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-4xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold text-[var(--text-main)]">Denah Meja Kedai Kiry (12 Meja)</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {actionMode === 'select'
                ? 'Klik meja kosong untuk order baru, atau meja terisi untuk buka tagihan.'
                : sourceTable
                  ? `Asal: ${sourceTable.name} — sekarang klik meja tujuan`
                  : `Mode ${actionMode === 'move' ? 'Pindah Meja' : 'Gabung Meja'}: pilih meja asal terlebih dahulu`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setActionMode(actionMode === 'move' ? 'select' : 'move');
                setSourceTable(null);
              }}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                actionMode === 'move'
                  ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)] border-[var(--accent-warm)]'
                  : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)]'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Pindah Meja
            </button>
            <button
              onClick={() => {
                setActionMode(actionMode === 'merge' ? 'select' : 'merge');
                setSourceTable(null);
              }}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                actionMode === 'merge'
                  ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)] border-[var(--accent-warm)]'
                  : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)]'
              }`}
            >
              <Merge className="w-3.5 h-3.5" /> Gabung Meja
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {msg && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--accent-warm)]/15 border border-[var(--accent-warm)]/40 text-xs text-[var(--accent-warm)]">
            {msg}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.map((t) => {
            const isSelected = selectedTableId === t.id || sourceTable?.id === t.id;
            const statusStyle =
              t.status === 'empty'
                ? 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[#22C55E]'
                : t.status === 'waiting_payment'
                  ? 'border-[#EAB308]/60 bg-[#EAB308]/10'
                  : 'border-[var(--accent-cta)]/60 bg-[var(--accent-cta)]/10';

            const badge =
              t.status === 'empty'
                ? { text: 'Kosong', cls: 'bg-[#22C55E]/15 text-[#22C55E]' }
                : t.status === 'waiting_payment'
                  ? { text: 'Menunggu Bayar', cls: 'bg-[#EAB308]/20 text-[#EAB308]' }
                  : { text: 'Terisi', cls: 'bg-[var(--accent-cta)]/20 text-[var(--accent-cta)]' };

            return (
              <button
                key={t.id}
                onClick={() => handleTableClick(t)}
                className={`p-4 rounded-xl border text-left transition cursor-pointer min-h-[112px] flex flex-col justify-between ${statusStyle} ${
                  isSelected ? 'ring-2 ring-[#D4A373]' : ''
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-[var(--text-main)] text-sm">{t.name}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${badge.cls}`}>
                    {badge.text}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 mt-2">
                  <Users className="w-3.5 h-3.5" /> {t.capacity} kursi • {t.area}
                </div>
                {t.activeOrder && (
                  <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                    <span className="text-[var(--text-main)] truncate">{t.activeOrder.orderNumber}</span>
                    <span className="font-semibold text-[var(--accent-warm)] tabular-nums">
                      {formatRp(t.activeOrder.totalAmount)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
