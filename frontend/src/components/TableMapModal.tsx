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
      <div className="bg-[#242424] border border-[#333333] rounded-2xl w-full max-w-4xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold text-white">Denah Meja Kedai Kiry (12 Meja)</h3>
            <p className="text-xs text-neutral-400">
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
                  ? 'bg-[#D4A373] text-black border-[#D4A373]'
                  : 'bg-[#1A1A1A] text-neutral-200 border-[#333333]'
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
                  ? 'bg-[#D4A373] text-black border-[#D4A373]'
                  : 'bg-[#1A1A1A] text-neutral-200 border-[#333333]'
              }`}
            >
              <Merge className="w-3.5 h-3.5" /> Gabung Meja
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-[#1A1A1A] text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {msg && (
          <div className="mb-4 p-3 rounded-xl bg-[#D4A373]/15 border border-[#D4A373]/40 text-xs text-[#D4A373]">
            {msg}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.map((t) => {
            const isSelected = selectedTableId === t.id || sourceTable?.id === t.id;
            const statusStyle =
              t.status === 'empty'
                ? 'border-[#333333] bg-[#1A1A1A] hover:border-[#22C55E]'
                : t.status === 'waiting_payment'
                  ? 'border-[#EAB308]/60 bg-[#EAB308]/10'
                  : 'border-[#FF6B35]/60 bg-[#FF6B35]/10';

            const badge =
              t.status === 'empty'
                ? { text: 'Kosong', cls: 'bg-[#22C55E]/15 text-[#22C55E]' }
                : t.status === 'waiting_payment'
                  ? { text: 'Menunggu Bayar', cls: 'bg-[#EAB308]/20 text-[#EAB308]' }
                  : { text: 'Terisi', cls: 'bg-[#FF6B35]/20 text-[#FF6B35]' };

            return (
              <button
                key={t.id}
                onClick={() => handleTableClick(t)}
                className={`p-4 rounded-xl border text-left transition cursor-pointer min-h-[112px] flex flex-col justify-between ${statusStyle} ${
                  isSelected ? 'ring-2 ring-[#D4A373]' : ''
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-white text-sm">{t.name}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${badge.cls}`}>
                    {badge.text}
                  </span>
                </div>
                <div className="text-xs text-neutral-400 flex items-center gap-1.5 mt-2">
                  <Users className="w-3.5 h-3.5" /> {t.capacity} kursi • {t.area}
                </div>
                {t.activeOrder && (
                  <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                    <span className="text-neutral-300 truncate">{t.activeOrder.orderNumber}</span>
                    <span className="font-semibold text-[#D4A373] tabular-nums">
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
