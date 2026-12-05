import React, { useState } from 'react';
import { Coffee, ShieldCheck, UserCheck, ChefHat, Loader2, Sun, Moon } from 'lucide-react';
import { signIn } from '../services/authClient';
import { PosHeroIllustration } from '../components/InkdexIllustrations';

interface LoginPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSuccess: () => void;
}

const QUICK_ACCOUNTS = [
  {
    role: 'Owner / Admin',
    email: 'owner@kedaikiry.id',
    password: 'password123',
    desc: 'Laporan, resep/HPP, dan PIN void (123456)',
    icon: ShieldCheck,
  },
  {
    role: 'Kasir / Waiter',
    email: 'kasir@kedaikiry.id',
    password: 'password123',
    desc: 'Transaksi POS, denah meja, member, tutup shift',
    icon: UserCheck,
  },
  {
    role: 'Dapur / Barista',
    email: 'dapur@kedaikiry.id',
    password: 'password123',
    desc: 'Layar antrean dapur & status menu habis',
    icon: ChefHat,
  },
];

export const LoginPage: React.FC<LoginPageProps> = ({ theme, onToggleTheme, onSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await signIn.email({
        email: targetEmail,
        password: targetPassword,
      });
      if (res.error) {
        setError(res.error.message || 'Email atau password salah');
      } else {
        onSuccess();
      }
    } catch (err) {
      setError((err as Error).message || 'Gagal terhubung ke server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-6 md:p-8 shadow-xl">
        {/* Brand & Form */}
        <div className="flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent-warm)]">
                  <Coffee className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[var(--text-main)]">Saji POS</h1>
                  <p className="text-xs text-[var(--accent-warm)] font-semibold">Kedai Kiry</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
                title={theme === 'light' ? 'Ganti ke Mode Gelap' : 'Ganti ke Mode Terang'}
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>

            <h2 className="text-lg font-bold text-[var(--text-main)] mb-1">Masuk Kasir & Staf</h2>
            <p className="text-sm text-[var(--text-muted)] mb-5">
              Masukkan akun Kedai Kiry sesuai tugas shift Anda.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-sm text-[#EF4444]">
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLogin(email, password);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@kedaikiry.id"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-warm)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-warm)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-[var(--accent-cta)] hover:opacity-90 disabled:opacity-60 font-semibold text-sm text-white flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Masuk
              </button>
            </form>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] mt-6">
            Kedai Kiry • Kasir, Dapur & Stok
          </p>
        </div>

        {/* Pilihan Akun Cepat */}
        <div className="bg-[var(--bg-app)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="mb-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-2">
              <PosHeroIllustration className="w-full h-28" />
            </div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[var(--text-main)]">Pilih Akun Cepat</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-main)] font-medium">
                Mode Uji
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              Klik salah satu peran untuk masuk langsung:
            </p>

            <div className="space-y-2.5">
              {QUICK_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                      handleLogin(acc.email, acc.password);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] transition cursor-pointer flex items-start gap-3"
                  >
                    <div className="mt-0.5 p-2 rounded-lg bg-[var(--bg-elevated)] text-[var(--accent-warm)]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[var(--text-main)]">{acc.role}</span>
                        <span className="text-[11px] text-[var(--text-muted)]">{acc.email}</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">{acc.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            Password default: <code className="font-semibold text-[var(--text-main)]">password123</code>
          </div>
        </div>
      </div>
    </div>
  );
};
