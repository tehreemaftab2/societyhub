import React, { useEffect, useState } from 'react';
import { Shield, ArrowRight, KeyRound } from 'lucide-react';
import { Modal } from './ui/Primitives.tsx';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import type { SessionUser } from '../lib/api.ts';

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@societyhub.com', pass: 'Admin@123' },
  { role: 'Society Admin', email: 'societyadmin@societyhub.com', pass: 'Society@123' },
  { role: 'Resident', email: 'resident@societyhub.com', pass: 'Resident@123' },
  { role: 'Security Guard', email: 'guard@societyhub.com', pass: 'Guard@123' },
  { role: 'Staff', email: 'staff@societyhub.com', pass: 'Staff@123' },
];

export function AuthModal({
  open,
  initialMode,
  onClose,
  onSuccess,
  onToast,
}: {
  open: boolean;
  initialMode: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: SessionUser) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [societyId, setSocietyId] = useState('');
  const [societies, setSocieties] = useState<Array<{ id: number; name: string; city: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (open) {
      apiRequest<Array<{ id: number; name: string; city: string }>>('/api/public/societies')
        .then((list) => {
          setSocieties(list);
          if (list.length > 0 && !societyId) setSocietyId(String(list[0].id));
        })
        .catch(() => {});
    }
  }, [open]);

  const submitLogin = async (loginEmail: string, loginPass: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        body: { email: loginEmail, password: loginPass },
      });
      setAuthToken(res.token);
      onToast('success', `Welcome back, ${res.user.full_name}`);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await submitLogin(email, password);
      return;
    }
    if (password.length < 8) {
      onToast('error', 'Password must be at least 8 characters long.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/register', {
        method: 'POST',
        body: { full_name: fullName, email, phone, password, society_id: Number(societyId) },
      });
      setAuthToken(res.token);
      onToast('success', 'Resident account created. Welcome to SocietyHub.');
      onSuccess(res.user);
      onClose();
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={mode === 'login' ? 'Sign In to SocietyHub' : 'Resident Registration'} maxWidth="max-w-xl">
      <div className="space-y-5">
        <div className="flex gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#121212]">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'login' ? 'bg-white dark:bg-[#242424] text-[#111111] dark:text-white shadow-xs' : 'text-neutral-500'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'register' ? 'bg-white dark:bg-[#242424] text-[#111111] dark:text-white shadow-xs' : 'text-neutral-500'
            }`}
          >
            Resident Sign Up
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (512) 555-0190"
                    className="w-full px-3 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">Residential Society *</label>
                <select
                  value={societyId}
                  onChange={(e) => setSocietyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                >
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Public registration assigns the Resident role only. Society Admin, Staff, and Guard accounts are provisioned internally.
                </p>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@societyhub.com"
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">Password *</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Resident Account'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {mode === 'login' && (
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              <KeyRound className="w-3.5 h-3.5 text-[#E8490F]" />
              <span>Demo Test Accounts (Click to sign in directly)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => submitLogin(acc.email, acc.pass)}
                  className="text-left p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-[#E8490F] bg-[#F7F7F7] dark:bg-[#141414] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111111] dark:text-white">{acc.role}</span>
                    <Shield className="w-3 h-3 text-[#E8490F]" />
                  </div>
                  <p className="text-[11px] font-mono text-neutral-500 truncate mt-0.5">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
