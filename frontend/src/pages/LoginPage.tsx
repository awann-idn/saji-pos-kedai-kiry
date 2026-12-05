import React, { useState } from 'react';
import { Coffee, ShieldCheck, UserCheck, ChefHat, Loader2 } from 'lucide-react';
import { signIn } from '../services/authClient';
import { PosHeroIllustration } from '../components/InkdexIllustrations';

interface LoginPageProps {
  onSuccess: () => void;
}

const QUICK_ACCOUNTS = [
  {
    role: 'Owner / Admin',
    email: 'owner@kedaikiry.id',
    password: 'password123',
    desc: 'Akses penuh, Laporan HPP, Resep, Void PIN: 123456',
    icon: ShieldCheck,
    accent: 'border-[#D4A373]/50 hover:border-[#D4A373] bg-[#D4A373]/10',
  },
  {
    role: 'Kasir / Waiter',
    email: 'kasir@kedaikiry.id',
    password: 'password123',
    desc: 'POS Kasir, Denah Meja, Member, Shift Closing',
    icon: UserCheck,
    accent: 'border-[#FF6B35]/50 hover:border-[#FF6B35] bg-[#FF6B35]/10',
  },
  {
    role: 'Dapur / Barista',
    email: 'dapur@kedaikiry.id',
    password: 'password123',
    desc: 'Kitchen Display System (KDS) & Status Sold Out',
    icon: ChefHat,
    accent: 'border-[#22C55E]/50 hover:border-[#22C55E] bg-[#22C55E]/10',
  },
];

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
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
    <div className="min-h-screen bg-[#1A1A1A] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6 bg-[#242424] border border-[#333333] rounded-2xl p-6 md:p-8 shadow-2xl">
        {/* Brand & Form */}
        <div className="flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-[#D4A373]/15 border border-[#D4A373]/40 flex items-center justify-center text-[#D4A373]">
                <Coffee className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">Saji POS</h1>
                <p className="text-xs text-[#D4A373] font-medium">Kedai Kiry • Operational System</p>
              </div>
            </div>

            <h2 className="text-lg font-semibold text-white mb-1">Masuk ke Sistem</h2>
            <p className="text-sm text-neutral-400 mb-5">
              Autentikasi aman berbasis peran menggunakan Better Auth.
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
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@kedaikiry.id"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-sm text-white focus:outline-none focus:border-[#D4A373]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-sm text-white focus:outline-none focus:border-[#D4A373]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-[#FF6B35] hover:bg-[#ff571a] disabled:opacity-60 font-semibold text-sm text-white flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Masuk
              </button>
            </form>
          </div>

          <p className="text-[11px] text-neutral-500 mt-6">
            Saji POS v1.0 • Tauri + React TS + Better Auth + PostgreSQL
          </p>
        </div>

        {/* Quick Login Testing */}
        <div className="bg-[#1A1A1A] border border-[#333333] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="mb-3 rounded-xl bg-[#242424]/60 border border-[#333333] p-2">
              <PosHeroIllustration className="w-full h-28" />
            </div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white">Quick Login (Demo & Testing)</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#D4A373]/15 text-[#D4A373]">
                1-Klik Masuk
              </span>
            </div>
            <p className="text-xs text-neutral-400 mb-4">
              Pilih peran untuk langsung menguji alur Kasir, KDS Dapur, dan Dashboard Owner:
            </p>

            <div className="space-y-3">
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
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${acc.accent}`}
                  >
                    <div className="mt-0.5 p-2 rounded-lg bg-[#242424] text-white">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{acc.role}</span>
                        <span className="text-[11px] text-neutral-400">{acc.email}</span>
                      </div>
                      <p className="text-xs text-neutral-400 mt-0.5">{acc.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#333333] text-xs text-neutral-500">
            Semua akun demo memakai password: <code className="text-neutral-300">password123</code>
          </div>
        </div>
      </div>
    </div>
  );
};
