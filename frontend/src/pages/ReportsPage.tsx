import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Printer, ShieldAlert, TrendingUp } from 'lucide-react';
import { apiFetch } from '../services/api';
import { formatDateTime, formatRp } from '../utils/format';

interface ReportsPageProps {
  refreshSignal: number;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ refreshSignal }) => {
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState<{
    kpi: {
      grossSales: number;
      netSales: number;
      totalCogs: number;
      grossProfit: number;
      marginPercent: number;
      totalTransactions: number;
      aov: number;
      lowStockCount: number;
    };
    dailyTrend: Array<{ date: string; revenue: number; profit: number; orders: number }>;
  } | null>(null);
  const [menus, setMenus] = useState<
    Array<{
      menuId: string;
      name: string;
      qtySold: number;
      revenue: number;
      cogs: number;
      grossProfit: number;
      marginPercent: number;
    }>
  >([]);
  const [peakHours, setPeakHours] = useState<Array<{ hour: string; count: number; revenue: number }>>([]);
  const [voidLogs, setVoidLogs] = useState<
    Array<{
      id: string;
      orderId: string;
      voidType: string;
      reason: string;
      amountVoided: number;
      requestedBy: string;
      approvedBy: string;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    Promise.all([
      apiFetch<NonNullable<typeof summary>>(`/api/reports/summary?days=${days}`),
      apiFetch<{ menus: typeof menus }>(`/api/reports/menu-profitability?days=${days}`),
      apiFetch<{ peakHours: typeof peakHours }>(`/api/reports/peak-hours?days=${days}`),
      apiFetch<{ logs: typeof voidLogs }>('/api/reports/void-logs'),
    ]).then(([s, m, p, v]) => {
      setSummary(s);
      setMenus(m.menus);
      setPeakHours(p.peakHours);
      setVoidLogs(v.logs);
    });
  }, [days, refreshSignal]);

  const maxPeak = Math.max(1, ...peakHours.map((h) => h.count));

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[var(--accent-warm)]" />
            Laporan Keuangan, HPP (COGS) & Analitik
          </h2>
          <p className="text-xs text-[var(--text-muted)]">Ringkasan kinerja Kedai Kiry {days} hari terakhir</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
          >
            <option value={1}>Hari Ini</option>
            <option value={7}>7 Hari Terakhir</option>
            <option value={30}>30 Hari Terakhir</option>
          </select>
          <a
            href={`/api/reports/export/csv?days=${days}`}
            className="min-h-[40px] px-3.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent-warm)]" /> Export Excel (CSV)
          </a>
          <button
            onClick={() => window.print()}
            className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent-cta)] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak PDF
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Omzet Kotor', val: formatRp(summary.kpi.grossSales), sub: `${summary.kpi.totalTransactions} transaksi` },
            { label: 'Omzet Bersih (Net)', val: formatRp(summary.kpi.netSales), sub: `AOV ${formatRp(summary.kpi.aov)}` },
            { label: 'Total HPP (COGS)', val: formatRp(summary.kpi.totalCogs), sub: 'Dari resep BOM' },
            {
              label: 'Laba Kotor & Margin',
              val: formatRp(summary.kpi.grossProfit),
              sub: `Margin ${summary.kpi.marginPercent}%`,
              highlight: true,
            },
          ].map((k) => (
            <div
              key={k.label}
              className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1"
            >
              <div className="text-xs text-[var(--text-muted)]">{k.label}</div>
              <div
                className={`text-xl font-bold tabular-nums ${
                  k.highlight ? 'text-[#22C55E]' : 'text-white'
                }`}
              >
                {k.val}
              </div>
              <div className="text-[11px] text-[var(--accent-warm)]">{k.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Peak Hours Chart */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-[var(--accent-cta)]" />
          Jam Sibuk (Peak Hours) — Distribusi Transaksi per Jam
        </h3>
        <div className="flex items-end gap-2 h-40 pt-4">
          {peakHours.map((h) => {
            const pct = Math.round((h.count / maxPeak) * 100);
            return (
              <div key={h.hour} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                  {h.count > 0 ? h.count : ''}
                </span>
                <div className="w-full bg-[var(--bg-app)] rounded-t-lg h-28 flex items-end overflow-hidden">
                  <div
                    style={{ height: `${pct}%` }}
                    className="w-full bg-gradient-to-t from-[#FF6B35] to-[#D4A373] rounded-t-lg transition-all"
                  />
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">{h.hour.slice(0, 2)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Profitabilitas per Menu & Audit Void */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[var(--border-subtle)] font-bold text-sm text-[var(--text-main)]">
            Profitabilitas & Peringkat Menu (Best Sellers → Slow Moving)
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)] sticky top-0">
                <tr>
                  <th className="p-3">Menu</th>
                  <th className="p-3">Terjual</th>
                  <th className="p-3">Omzet</th>
                  <th className="p-3">HPP</th>
                  <th className="p-3 text-right">Laba & Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#333333]">
                {menus.map((m) => (
                  <tr key={m.menuId}>
                    <td className="p-3 font-medium text-[var(--text-main)]">{m.name}</td>
                    <td className="p-3 tabular-nums">{m.qtySold}</td>
                    <td className="p-3 tabular-nums">{formatRp(m.revenue)}</td>
                    <td className="p-3 tabular-nums text-[var(--text-muted)]">{formatRp(m.cogs)}</td>
                    <td className="p-3 text-right tabular-nums text-[#22C55E] font-semibold">
                      {formatRp(m.grossProfit)} ({m.marginPercent}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[var(--border-subtle)] font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
            Audit Log Void
          </div>
          <div className="p-3 space-y-2 max-h-72 overflow-y-auto">
            {voidLogs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] p-3">Belum ada transaksi di-void.</p>
            ) : (
              voidLogs.map((v) => (
                <div key={v.id} className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-[#EF4444]">
                    <span>{v.voidType.toUpperCase()}</span>
                    <span className="tabular-nums">{formatRp(v.amountVoided)}</span>
                  </div>
                  <div className="text-[var(--text-main)]">{v.reason}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Req: {v.requestedBy} • App: {v.approvedBy} • {formatDateTime(v.createdAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
