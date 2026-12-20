import React, { useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { ROLE_LABELS, ROLE_SUMMARIES } from '../lib/format';
import type { UserRole } from '../types';
import { BrandMark } from '../components/ui/Primitives';

const HERO_IMAGE = '/src/assets/images/login_winter_relief_1797703157356.jpg';

const DEMO_ACCOUNTS: Array<{ role: UserRole; name: string; email: string }> = [
  { role: 'admin', name: 'Ananya Sharma', email: 'admin@blanketrun.org' },
  { role: 'centre', name: 'Rohan Verma', email: 'centre@blanketrun.org' },
  { role: 'volunteer', name: 'Priya Nair', email: 'volunteer@blanketrun.org' },
  { role: 'donor', name: 'Vikram Mehta', email: 'donor@blanketrun.org' },
];

export function LoginPage() {
  const { login, switchRole, isAuthenticating } = useAuth();
  const [email, setEmail] = useState('admin@blanketrun.org');
  const [password, setPassword] = useState('Winter2026!');
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both email address and password.');
      return;
    }
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
    }
  };

  const handleQuickRole = async (role: UserRole) => {
    setError(null);
    try {
      await switchRole(role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start demo session.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] grid grid-cols-1 lg:grid-cols-12">
      {/* Left editorial photography column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-10 bg-[#172B4D] overflow-hidden">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="Folded wool blankets organized on birch shelves inside a northern winter community hub"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-[#172B4D]" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#10203A]/90 via-[#172B4D]/45 to-[#172B4D]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <BrandMark className="w-7 h-7" />
          <span className="text-base font-semibold tracking-tight">Blanket Run</span>
        </div>

        <div className="relative z-10 max-w-lg text-white">
          <h2 className="text-3xl font-semibold tracking-tight leading-snug text-balance">
            Every blanket counts. Every delivery matters.
          </h2>
          <p className="mt-3 text-sm text-white/85 leading-relaxed">
            Coordinate winter supply donations, collection centre inventory, shelter requests,
            and volunteer routes with atomic reservation protection across the northern metro network.
          </p>
          <div className="mt-8 pt-6 border-t border-white/20 grid grid-cols-3 gap-6">
            <div>
              <div className="text-lg font-semibold tabular-nums font-mono">4 hubs</div>
              <div className="mt-0.5 text-xs text-white/75">Collection network</div>
            </div>
            <div>
              <div className="text-lg font-semibold tabular-nums font-mono">6 shelters</div>
              <div className="mt-0.5 text-xs text-white/75">Active partners</div>
            </div>
            <div>
              <div className="text-lg font-semibold tabular-nums font-mono">Atomic</div>
              <div className="mt-0.5 text-xs text-white/75">Stock reservations</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right sign-in panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-14 bg-white">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <BrandMark className="w-7 h-7" />
            <span className="text-base font-semibold tracking-tight text-[#172B4D]">
              Blanket Run
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[#172B4D]">
            Sign in to workspace
          </h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            Use your network account or open a sample role session below.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#172B4D] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 text-sm text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:ring-2 focus:ring-[#172B4D]/20 focus:border-[#172B4D]"
                placeholder="name@blanketrun.org"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-[#172B4D]">
                  Password
                </label>
                <span className="text-[11px] font-mono text-[#64748B]">Demo: Winter2026!</span>
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 px-3 text-sm text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:ring-2 focus:ring-[#172B4D]/20 focus:border-[#172B4D]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-[#C45151] bg-[#FBEEEE] border border-[#C45151]/25 rounded-md px-3 py-2.5"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isAuthenticating}
              className="w-full h-10 flex items-center justify-center gap-2 text-sm font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{isAuthenticating ? 'Signing in…' : 'Sign in'}</span>
              {!isAuthenticating && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Direct role entry for judges */}
          <div className="mt-9 pt-6 border-t border-[#E5E9EF]">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-semibold text-[#172B4D]">Quick role preview</h2>
              <span className="text-[11px] text-[#64748B]">Sample accounts</span>
            </div>
            <div className="divide-y divide-[#E5E9EF] border border-[#E5E9EF] rounded-md overflow-hidden">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.role}
                  type="button"
                  disabled={isAuthenticating}
                  onClick={() => handleQuickRole(acct.role)}
                  className="w-full text-left px-3.5 py-2.5 bg-white hover:bg-[#F7F8FA] transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#172B4D]">
                      {ROLE_LABELS[acct.role]}
                      <span className="font-normal text-[#64748B]"> · {acct.name}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B] truncate">
                      {ROLE_SUMMARIES[acct.role]}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
