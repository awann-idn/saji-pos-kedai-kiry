import React, { useEffect, useState } from 'react';
import { Calculator, Save, Settings as SettingsIcon } from 'lucide-react';
import type { SystemSettings, UserRole } from '../types';
import { apiFetch } from '../services/api';
import { formatDateTime, formatRp } from '../utils/format';

interface SettingsShiftPageProps {
  role: UserRole;
  onSettingsUpdated: (cfg: SystemSettings) => void;
}

interface ShiftData {
  id: string;
  cashierName: string;
  openedAt: string;
  closedAt: string | null;
  openingCash: number;
  expectedCash: number;
  actualCash: number | null;
  cashDifference: number | null;
  totalSales: number;
  status: 'open' | 'closed';
}

export const SettingsShiftPage: React.FC<SettingsShiftPageProps> = ({
  role,
  onSettingsUpdated,
}) => {
  const [cfg, setCfg] = useState<SystemSettings | null>(null);
  const [currentShift, setCurrentShift] = useState<ShiftData | null>(null);
  const [breakdown, setBreakdown] = useState<Record<string, number> | null>(null);
  const [shiftHistory, setShiftHistory] = useState<ShiftData[]>([]);
  const [cashInput, setCashInput] = useState('500000');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [sRes, curRes, histRes] = await Promise.all([
      apiFetch<{ settings: SystemSettings }>('/api/system/settings'),
      apiFetch<{ shift: ShiftData | null; breakdown: Record<string, number> | null }>(
        '/api/system/shifts/current'
      ),
      apiFetch<{ shifts: ShiftData[] }>('/api/system/shifts'),
    ]);
    setCfg(sRes.settings);
    setCurrentShift(curRes.shift);
    setBreakdown(curRes.breakdown);
    setShiftHistory(histRes.shifts);
  };

  useEffect(() => {
    load();
  }, []);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/system/shifts/open', {
      method: 'POST',
      body: JSON.stringify({ openingCash: Number(cashInput) || 0 }),
    });
    setMsg('Shift baru berhasil dibuka.');
    load();
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ closingReport: { cashDifference: number } }>('/api/system/shifts/close', {
      method: 'POST',
      body: JSON.stringify({ actualCash: Number(cashInput) || 0 }),
    });
    setMsg(`Shift ditutup. Selisih kas: ${formatRp(res.closingReport.cashDifference)}`);
    load();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    const res = await apiFetch<{ settings: SystemSettings }>('/api/system/settings', {
      method: 'PUT',
      body: JSON.stringify(cfg),
    });
    onSettingsUpdated(res.settings);
    setMsg('Pengaturan pajak & service charge berhasil disimpan.');
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#D4A373]" />
          Shift Kasir (Closing) & Pengaturan Sistem
        </h2>
        <p className="text-xs text-neutral-400">
          Rekap modal awal, uang fisik vs sistem, serta konfigurasi PB1/PPN & Service Charge
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 text-xs text-[#22C55E]">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Shift Management */}
        <div className="bg-[#242424] border border-[#333333] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Manajemen Shift Kasir</h3>

          {currentShift ? (
            <form onSubmit={handleCloseShift} className="space-y-4">
              <div className="p-4 rounded-xl bg-[#1A1A1A] border border-[#22C55E]/40 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-400">Kasir Aktif</span>
                  <span className="font-bold text-white">{currentShift.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Modal Awal Laci</span>
                  <span className="tabular-nums">{formatRp(currentShift.openingCash)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Penjualan Shift Ini</span>
                  <span className="tabular-nums text-[#D4A373] font-bold">
                    {formatRp(currentShift.totalSales)}
                  </span>
                </div>
                {breakdown && (
                  <div className="pt-2 border-t border-[#333333] grid grid-cols-2 gap-1 text-[11px] text-neutral-300">
                    <span>Tunai: {formatRp(breakdown.cash || 0)}</span>
                    <span>QRIS: {formatRp(breakdown.qris || 0)}</span>
                    <span>Debit: {formatRp(breakdown.debit || 0)}</span>
                    <span>Kredit: {formatRp(breakdown.credit || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#333333] font-bold">
                  <span>Ekspektasi Uang Tunai di Laci</span>
                  <span className="text-[#22C55E] tabular-nums">
                    {formatRp(currentShift.expectedCash)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">
                  Uang Tunai Fisik di Laci (Rp)
                </label>
                <input
                  type="number"
                  required
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1A1A] border border-[#333333] text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#FF6B35] font-bold text-sm text-white cursor-pointer"
              >
                Tutup Shift & Hitung Selisih
              </button>
            </form>
          ) : (
            <form onSubmit={handleOpenShift} className="space-y-4">
              <p className="text-xs text-neutral-400">
                Belum ada shift terbuka untuk akun Anda. Masukkan modal awal kas untuk membuka shift.
              </p>
              <input
                type="number"
                required
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                placeholder="Modal awal kas (Rp)"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1A1A] border border-[#333333] text-sm text-white"
              />
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#22C55E] font-bold text-sm text-black cursor-pointer"
              >
                Buka Shift Kasir
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#333333]">
            <h4 className="text-xs font-semibold text-neutral-400 mb-2">Riwayat Shift</h4>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {shiftHistory.map((s) => (
                <div
                  key={s.id}
                  className="p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-xs flex justify-between"
                >
                  <div>
                    <div className="font-semibold text-white">{s.cashierName}</div>
                    <div className="text-[11px] text-neutral-500">{formatDateTime(s.openedAt)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-[#D4A373] tabular-nums">{formatRp(s.totalSales)}</div>
                    <div className="text-[11px] text-neutral-400">
                      {s.status === 'open' ? 'Aktif' : `Selisih: ${formatRp(s.cashDifference || 0)}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Settings Pajak & Service Charge (Owner) */}
        <div className="bg-[#242424] border border-[#333333] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-[#D4A373]" />
            Pengaturan Pajak & Service Charge {role !== 'owner' && '(Khusus Owner)'}
          </h3>

          {cfg && (
            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 mb-1">Nama Kedai</label>
                  <input
                    disabled={role !== 'owner'}
                    value={cfg.storeName}
                    onChange={(e) => setCfg({ ...cfg, storeName: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 mb-1">Telepon</label>
                  <input
                    disabled={role !== 'owner'}
                    value={cfg.storePhone}
                    onChange={(e) => setCfg({ ...cfg, storePhone: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1A1A1A] border border-[#333333] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Pajak Restoran (PB1 / PPN %)</span>
                  <input
                    type="checkbox"
                    disabled={role !== 'owner'}
                    checked={cfg.taxEnabled}
                    onChange={(e) => setCfg({ ...cfg, taxEnabled: e.target.checked })}
                    className="accent-[#D4A373] w-4 h-4"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <input
                    type="number"
                    disabled={role !== 'owner'}
                    value={cfg.taxRate}
                    onChange={(e) => setCfg({ ...cfg, taxRate: Number(e.target.value) })}
                    className="w-24 min-h-[38px] px-3 rounded-lg bg-[#242424] border border-[#333333] text-white"
                  />
                  <label className="flex items-center gap-1.5 text-neutral-300">
                    <input
                      type="checkbox"
                      disabled={role !== 'owner'}
                      checked={cfg.taxApplyDineIn}
                      onChange={(e) => setCfg({ ...cfg, taxApplyDineIn: e.target.checked })}
                    />
                    Dine-in
                  </label>
                  <label className="flex items-center gap-1.5 text-neutral-300">
                    <input
                      type="checkbox"
                      disabled={role !== 'owner'}
                      checked={cfg.taxApplyTakeAway}
                      onChange={(e) => setCfg({ ...cfg, taxApplyTakeAway: e.target.checked })}
                    />
                    Take-away
                  </label>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1A1A1A] border border-[#333333] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Service Charge (%)</span>
                  <input
                    type="checkbox"
                    disabled={role !== 'owner'}
                    checked={cfg.serviceChargeEnabled}
                    onChange={(e) => setCfg({ ...cfg, serviceChargeEnabled: e.target.checked })}
                    className="accent-[#D4A373] w-4 h-4"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <input
                    type="number"
                    disabled={role !== 'owner'}
                    value={cfg.serviceChargeRate}
                    onChange={(e) => setCfg({ ...cfg, serviceChargeRate: Number(e.target.value) })}
                    className="w-24 min-h-[38px] px-3 rounded-lg bg-[#242424] border border-[#333333] text-white"
                  />
                  <label className="flex items-center gap-1.5 text-neutral-300">
                    <input
                      type="checkbox"
                      disabled={role !== 'owner'}
                      checked={cfg.serviceApplyDineIn}
                      onChange={(e) => setCfg({ ...cfg, serviceApplyDineIn: e.target.checked })}
                    />
                    Dine-in
                  </label>
                  <label className="flex items-center gap-1.5 text-neutral-300">
                    <input
                      type="checkbox"
                      disabled={role !== 'owner'}
                      checked={cfg.serviceApplyTakeAway}
                      onChange={(e) => setCfg({ ...cfg, serviceApplyTakeAway: e.target.checked })}
                    />
                    Take-away
                  </label>
                </div>
              </div>

              {role === 'owner' && (
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-xl bg-[#FF6B35] font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" /> Simpan Pengaturan
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
