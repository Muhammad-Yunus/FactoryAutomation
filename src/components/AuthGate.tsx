import { Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { UserProfile } from '../types/factory';

interface AuthGateProps {
  initialized: boolean;
  databaseMode: 'postgresql' | 'memory-fallback';
  onAuthenticated: (token: string, user: UserProfile) => void;
}

export function AuthGate({ initialized, databaseMode, onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'bootstrap' | 'login' | 'register'>(
    initialized ? 'login' : 'bootstrap',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveMode = !initialized ? 'bootstrap' : mode === 'bootstrap' ? 'login' : mode;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint =
        effectiveMode === 'bootstrap'
          ? '/api/auth/bootstrap'
          : effectiveMode === 'register'
            ? '/api/auth/register'
            : '/api/auth/login';

      const body =
        effectiveMode === 'login' ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await res.json()) as {
        token?: string;
        user?: UserProfile;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(data.error ?? 'Authentication failed. Check your credentials.');
        setSubmitting(false);
        return;
      }

      onAuthenticated(data.token, data.user);
    } catch {
      setError('Unable to reach authentication server.');
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-[#090e10] px-4 py-8">
      {/* Subtle architectural grid backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(94, 224, 38, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(94, 224, 38, 0.08) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#12191b]/95 p-7 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 36 32" className="h-7 w-8" aria-hidden="true">
              <polygon points="2,28 11,4 19,4 19,20 11,20 8,28" fill="#ffffff" />
              <polygon points="19,16 27,4 34,4 25,28 19,28" fill="#63e029" />
            </svg>
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight text-white">
                Factory Automation
              </h1>
              <p className="text-[12px] text-zinc-400">
                Production Line Control &amp; Digital Twin
              </p>
            </div>
          </div>
        </div>

        <div className="mb-5 rounded-xl border border-white/[0.06] bg-[#172023] px-3.5 py-2.5 text-[12px] text-zinc-300">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium text-white">
              {effectiveMode === 'bootstrap' ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-[#63e029]" />
                  Initial Administrator Setup
                </>
              ) : effectiveMode === 'register' ? (
                <>
                  <UserPlus className="h-4 w-4 text-[#63e029]" />
                  Register Operator Account
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-[#63e029]" />
                  Operator Sign In
                </>
              )}
            </span>
            <span className="font-mono-tabular text-[11px] text-zinc-400">
              {databaseMode === 'postgresql' ? 'PostgreSQL' : 'Preview Store'}
            </span>
          </div>
          {effectiveMode === 'bootstrap' && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
              No users exist yet. Create the first administrator account to secure the dashboard
              and manage external ingest API keys.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {effectiveMode !== 'login' && (
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Plant Supervisor"
                className="w-full rounded-lg border border-white/10 bg-[#0d1315] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 focus:border-[#63e029] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@factory.local"
              className="w-full rounded-lg border border-white/10 bg-[#0d1315] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 focus:border-[#63e029] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
              Password
            </label>
            <input
              type="password"
              required
              minLength={effectiveMode === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={effectiveMode === 'login' ? 'Enter password' : 'Minimum 8 characters'}
              className="w-full rounded-lg border border-white/10 bg-[#0d1315] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 focus:border-[#63e029] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#5ce026] px-4 py-2.5 text-[13px] font-semibold text-[#091206] transition-colors hover:bg-[#71f23b] disabled:opacity-60"
          >
            {submitting
              ? 'Authenticating...'
              : effectiveMode === 'bootstrap'
                ? 'Create Admin Account & Enter'
                : effectiveMode === 'register'
                  ? 'Create Operator Account'
                  : 'Sign In to Dashboard'}
          </button>
        </form>

        {initialized && (
          <div className="mt-5 flex items-center justify-center border-t border-white/[0.06] pt-4 text-[12px] text-zinc-400">
            {effectiveMode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
                className="hover:text-white"
              >
                Need an operator account? Register here
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
                className="hover:text-white"
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
