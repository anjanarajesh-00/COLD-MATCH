import React, { useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import type { User, UserRole } from '../types';
import { api, setStoredToken } from '../api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

const DEMO_USERS = [
  { email: 'farmer@coolmatch.in', role: 'farmer', label: 'Farmer / Shipper', name: 'Kavya Krishnan' },
  { email: 'owner@coolmatch.in', role: 'owner', label: 'Facility Operator', name: 'Ramesh Nair' },
  { email: 'dual@coolmatch.in', role: 'dual', label: 'Dual Role', name: 'Arun Varma' },
];

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('farmer@coolmatch.in');
  const [password, setPassword] = useState('demo');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [role, setRole] = useState<UserRole>('farmer');
  const [district, setDistrict] = useState('Alappuzha');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ email, password, name, phone, role, district });
      setStoredToken(res.access_token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <h3 className="text-base font-extrabold text-slate-900">
            {mode === 'login' ? 'Sign in to CoolMatch' : 'Create CoolMatch Account'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                mode === 'login' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                mode === 'register' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Register
            </button>
          </div>

          {mode === 'login' && (
            <div className="mt-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                1-Click Demo Accounts (password: demo)
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {DEMO_USERS.map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    onClick={() => {
                      setEmail(d.email);
                      setPassword('demo');
                      setError(null);
                    }}
                    className={`rounded-lg border p-2 text-left transition ${
                      email === d.email
                        ? 'border-teal-500 bg-teal-50/70'
                        : 'border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-teal-800">{d.role}</div>
                    <div className="truncate text-[10px] text-slate-600">{d.name.split(' ')[0]}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={submit} className="mt-4 space-y-3">
            {mode === 'register' && (
              <>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-slate-600">Full Name</span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-slate-600">Role</span>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-teal-500 focus:outline-none"
                    >
                      <option value="farmer">Farmer / Shipper</option>
                      <option value="owner">Facility Owner</option>
                      <option value="dual">Dual Role</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-slate-600">District</span>
                    <input
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-teal-500 focus:outline-none"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-slate-600">Phone</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </label>
              </>
            )}

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">Email</span>
              <input
                id="auth-email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">Password</span>
              <input
                id="auth-password-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </label>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              id="auth-submit-btn"
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
            >
              {busy ? 'Authenticating…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
