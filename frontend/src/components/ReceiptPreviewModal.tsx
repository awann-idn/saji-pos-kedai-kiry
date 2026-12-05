import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { Order, SystemSettings } from '../types';
import { formatDateTime, formatRp } from '../utils/format';

interface ReceiptPreviewModalProps {
  order: Order;
  settings: SystemSettings | null;
  changeAmount?: number;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  order,
  settings,
  changeAmount = 0,
  onClose,
}) => {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-md p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[var(--text-main)]">Preview Struk Thermal</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPaperWidth('58mm')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                paperWidth === '58mm' ? 'bg-[var(--accent-warm)] text-white' : 'bg-[var(--bg-app)] text-[var(--text-main)]'
              }`}
            >
              58mm
            </button>
            <button
              onClick={() => setPaperWidth('80mm')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                paperWidth === '80mm' ? 'bg-[var(--accent-warm)] text-white' : 'bg-[var(--bg-app)] text-[var(--text-main)]'
              }`}
            >
              80mm
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thermal Paper Preview */}
        <div className="bg-[var(--bg-app)] p-4 rounded-xl flex justify-center max-h-[60vh] overflow-y-auto">
          <div
            id="thermal-receipt"
            style={{ width: paperWidth === '58mm' ? '220px' : '300px' }}
            className="bg-white text-black p-4 font-mono text-[11px] leading-relaxed rounded shadow"
          >
            <div className="text-center border-b border-dashed border-neutral-400 pb-2 mb-2">
              <div className="font-bold text-sm">{settings?.storeName || 'Kedai Kiry'}</div>
              <div>{settings?.storeAddress || 'Jl. Kopi Nusantara No. 12'}</div>
              <div>Telp: {settings?.storePhone || '0812-3456-7890'}</div>
            </div>

            <div className="border-b border-dashed border-neutral-400 pb-2 mb-2 space-y-0.5">
              <div className="flex justify-between">
                <span>No: {order.orderNumber}</span>
                <span>{order.orderType === 'dine_in' ? 'DINE-IN' : 'TAKE-AWAY'}</span>
              </div>
              <div className="flex justify-between">
                <span>{order.tableName || `Antrean ${order.queueNumber || '-'}`}</span>
                <span>{formatDateTime(order.createdAt)}</span>
              </div>
              {order.customerName && <div>Pelanggan: {order.customerName}</div>}
            </div>

            <div className="border-b border-dashed border-neutral-400 pb-2 mb-2 space-y-1.5">
              {(order.items || [])
                .filter((i) => i.status === 'active')
                .map((item) => (
                  <div key={item.id}>
                    <div className="font-semibold">
                      {item.menuName} {item.variant ? `(${item.variant})` : ''}
                    </div>
                    <div className="flex justify-between">
                      <span>
                        {item.quantity} x {formatRp(item.unitPrice)}
                      </span>
                      <span>{formatRp(item.unitPrice * item.quantity)}</span>
                    </div>
                    {item.notes && <div className="text-[10px] italic">*{item.notes}</div>}
                  </div>
                ))}
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRp(order.subtotal)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon Poin</span>
                  <span>-{formatRp(order.discountAmount)}</span>
                </div>
              )}
              {order.serviceChargeAmount > 0 && (
                <div className="flex justify-between">
                  <span>Service Charge</span>
                  <span>{formatRp(order.serviceChargeAmount)}</span>
                </div>
              )}
              {order.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span>Pajak (PB1/PPN)</span>
                  <span>{formatRp(order.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs border-t border-dashed border-neutral-400 pt-1 mt-1">
                <span>TOTAL</span>
                <span>{formatRp(order.totalAmount)}</span>
              </div>
              {changeAmount > 0 && (
                <div className="flex justify-between">
                  <span>Kembalian</span>
                  <span>{formatRp(changeAmount)}</span>
                </div>
              )}
            </div>

            <div className="text-center border-t border-dashed border-neutral-400 pt-2 mt-3">
              <div>Terima kasih telah berkunjung</div>
              <div>Kedai Kiry • Saji POS</div>
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-4">
          <button
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-main)] cursor-pointer"
          >
            Tutup
          </button>
          <button
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] hover:opacity-90 text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Struk
          </button>
        </div>
      </div>
    </div>
  );
};
