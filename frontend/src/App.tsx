import React, { useEffect, useState } from 'react';
import {
  Coffee,
  LayoutGrid,
  ChefHat,
  Boxes,
  Users,
  BarChart3,
  Settings,
  LogOut,
  Bell,
  Loader2,
  Sun,
  Moon,
} from 'lucide-react';
import { signOut, useSession } from './services/authClient';
import { apiFetch, readClientCache, writeClientCache } from './services/api';
import { useRealtime } from './hooks/useRealtime';
import { playReadyChime } from './utils/format';
import type { Ingredient, SystemSettings, UserRole } from './types';
import { LoginPage } from './pages/LoginPage';
import { POSPage } from './pages/POSPage';
import { KdsPage } from './pages/KdsPage';
import { InventoryPage } from './pages/InventoryPage';
import { CustomersPage } from './pages/CustomersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsShiftPage } from './pages/SettingsShiftPage';

type NavKey = 'pos' | 'kds' | 'inventory' | 'customers' | 'reports' | 'settings';

const NAV_ITEMS: Array<{
  id: NavKey;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: UserRole[];
}> = [
  { id: 'pos', label: 'Kasir & Meja', icon: LayoutGrid, roles: ['owner', 'kasir'] },
  { id: 'kds', label: 'Dapur (KDS)', icon: ChefHat, roles: ['owner', 'kasir', 'dapur'] },
  { id: 'inventory', label: 'Stok & Resep', icon: Boxes, roles: ['owner', 'dapur'] },
  { id: 'customers', label: 'Pelanggan', icon: Users, roles: ['owner', 'kasir'] },
  { id: 'reports', label: 'Laporan', icon: BarChart3, roles: ['owner'] },
  { id: 'settings', label: 'Shift & Sistem', icon: Settings, roles: ['owner', 'kasir'] },
];

export function App() {
  const { data: session, isPending, refetch } = useSession();
  const user = session?.user as { id: string; name: string; email: string; role?: UserRole } | undefined;
  const role: UserRole = user?.role || 'kasir';

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return localStorage.getItem('saji-theme') === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('saji-theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const [activeNav, setActiveNav] = useState<NavKey>('pos');
  const [settings, setSettings] = useState<SystemSettings | null>(() =>
    readClientCache<SystemSettings>('sys_settings')
  );
  const [lowStockCount, setLowStockCount] = useState<number>(
    () => readClientCache<number>('low_stock_count') || 0
  );
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [readyAlert, setReadyAlert] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    if (role === 'dapur') setActiveNav('kds');
    else setActiveNav('pos');
  }, [user?.id, role]);

  const loadGlobalMeta = async () => {
    try {
      const [sRes, iRes] = await Promise.all([
        apiFetch<{ settings: SystemSettings }>('/api/system/settings'),
        apiFetch<{ ingredients: Ingredient[] }>('/api/inventory/ingredients'),
      ]);
      const low = iRes.ingredients.filter((i) => i.isLowStock).length;
      setSettings(sRes.settings);
      setLowStockCount(low);
      writeClientCache('sys_settings', sRes.settings);
      writeClientCache('low_stock_count', low);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) loadGlobalMeta();
  }, [user, refreshSignal]);

  useRealtime(Boolean(user), (ev, payload) => {
    setRefreshSignal((n) => n + 1);
    if (ev === 'kds:updated' && payload.kdsStatus === 'ready') {
      playReadyChime();
      const target = payload.tableName || payload.queueNumber || payload.orderNumber;
      setReadyAlert(`Pesanan ${target} sudah siap diantar!`);
      setTimeout(() => setReadyAlert(null), 5000);
    }
  });

  if (isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center text-[var(--text-muted)] gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-warm)]" />
        <span className="text-sm">Memuat Saji POS...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage theme={theme} onToggleTheme={toggleTheme} onSuccess={() => refetch()} />;
  }

  const allowedNavs = NAV_ITEMS.filter((n) => n.roles.includes(role));

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-main)] flex flex-col md:flex-row">
      {/* Sidebar Kiri */}
      <aside className="w-full md:w-56 bg-[var(--bg-sidebar)] border-b md:border-b-0 md:border-r border-[var(--border-subtle)] flex md:flex-col justify-between p-3 shrink-0">
        <div className="flex md:flex-col gap-3 md:gap-4 items-center md:items-stretch w-full">
          {/* Logo + Mobile Actions */}
          <div className="flex items-center justify-between w-full md:w-auto px-1 md:px-2 py-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent-warm)]">
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm text-[var(--text-main)] leading-tight">Saji POS</div>
                <div className="text-[11px] text-[var(--accent-warm)] font-medium">Kedai Kiry</div>
              </div>
            </div>

            <div className="flex md:hidden items-center gap-1.5">
              <button
                onClick={toggleTheme}
                title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
                className="min-h-[38px] px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <span className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--accent-warm)] uppercase">
                {role}
              </span>
              <button
                onClick={async () => {
                  await signOut();
                  refetch();
                }}
                title="Keluar"
                className="min-h-[38px] px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[#EF4444] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>

          {/* Menu Navigasi */}
          <nav className="flex md:flex-col gap-1 overflow-x-auto flex-1">
            {allowedNavs.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[var(--bg-card)] text-[var(--accent-warm)] border border-[var(--border-subtle)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.id === 'inventory' && lowStockCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#EAB308] text-black text-[10px] font-bold">
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Theme Toggle, User Info & Logout (Desktop) */}
        <div className="hidden md:flex flex-col gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button
            onClick={toggleTheme}
            className="min-h-[38px] px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] flex items-center justify-between cursor-pointer"
          >
            <span>{theme === 'light' ? 'Mode Terang' : 'Mode Gelap'}</span>
            {theme === 'light' ? <Sun className="w-4 h-4 text-[var(--accent-warm)]" /> : <Moon className="w-4 h-4 text-[var(--accent-warm)]" />}
          </button>

          <div className="px-2.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            <div className="text-xs font-bold text-[var(--text-main)] truncate">{user.name}</div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--accent-warm)] font-semibold">
              {role}
            </div>
          </div>

          <button
            onClick={async () => {
              await signOut();
              refetch();
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:text-[#EF4444] text-xs font-medium text-[var(--text-muted)] flex items-center gap-2 cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {readyAlert && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-xl bg-[#22C55E] text-black font-bold text-xs shadow-xl flex items-center gap-2">
            <Bell className="w-4 h-4" />
            {readyAlert}
          </div>
        )}

        {activeNav === 'pos' && <POSPage settings={settings} refreshSignal={refreshSignal} />}
        {activeNav === 'kds' && <KdsPage role={role} refreshSignal={refreshSignal} />}
        {activeNav === 'inventory' && <InventoryPage role={role} refreshSignal={refreshSignal} />}
        {activeNav === 'customers' && <CustomersPage />}
        {activeNav === 'reports' && <ReportsPage refreshSignal={refreshSignal} />}
        {activeNav === 'settings' && (
          <SettingsShiftPage role={role} onSettingsUpdated={setSettings} />
        )}
      </main>
    </div>
  );
}

export default App;
