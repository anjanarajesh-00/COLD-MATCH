import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { ApiError, authApi, type AuthUser, type DevPreview, type SessionInfo } from './api';

type Page = 'login' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password' | 'dashboard';

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function passwordChecks(pw: string) {
  return [
    { label: 'At least 8 characters', ok: pw.length >= 8 },
    { label: 'One uppercase letter (A–Z)', ok: /[A-Z]/.test(pw) },
    { label: 'One lowercase letter (a–z)', ok: /[a-z]/.test(pw) },
    { label: 'One number (0–9)', ok: /\d/.test(pw) },
    { label: 'One special character (!@#$…)', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

function isStrongPassword(pw: string): boolean {
  return passwordChecks(pw).every((c) => c.ok);
}

function initialPageFromUrl(): { page: Page; token: string } {
  const path = window.location.pathname.replace(/^\/auth/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || '';
  if (path.startsWith('/register')) return { page: 'register', token: '' };
  if (path.startsWith('/verify-email')) return { page: 'verify-email', token };
  if (path.startsWith('/forgot-password')) return { page: 'forgot-password', token: '' };
  if (path.startsWith('/reset-password')) return { page: 'reset-password', token };
  if (path.startsWith('/dashboard')) return { page: 'dashboard', token: '' };
  return { page: 'login', token: '' };
}

export function App() {
  const init = initialPageFromUrl();
  const [page, setPage] = useState<Page>(init.page);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Global feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [devPreview, setDevPreview] = useState<DevPreview | null>(null);

  // Sign In form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Register form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);

  // Email verification form
  const [verifyToken, setVerifyToken] = useState(init.token);
  const [resendEmail, setResendEmail] = useState('');

  // Forgot & Reset Password forms
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetMode, setResetMode] = useState<'otp' | 'token'>(init.token ? 'token' : 'otp');
  const [resetToken, setResetToken] = useState(init.token);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Confirm Sign Out modal
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const navigate = (next: Page, preserveSuccess = false) => {
    setPage(next);
    setError(null);
    if (!preserveSuccess) setSuccess(null);
    const base = window.location.pathname.startsWith('/auth') ? '/auth' : '';
    const targetPath = next === 'login' ? `${base}/` : `${base}/${next}`;
    window.history.replaceState({}, '', targetPath);
  };

  // Restore active session on load
  useEffect(() => {
    const check = async () => {
      try {
        const res = await authApi.me();
        setUser(res.user);
        setSession(res.session);
        if (init.page !== 'verify-email' && init.page !== 'reset-password') {
          setPage('dashboard');
        }
      } catch {
        setUser(null);
        setSession(null);
        if (init.page === 'dashboard') {
          setPage('login');
        }
      } finally {
        setCheckingAuth(false);
      }
    };
    check();
    // Auto-verify if opened with ?token=... on /verify-email
    if (init.page === 'verify-email' && init.token) {
      authApi
        .verifyEmail(init.token)
        .then((res) => {
          setSuccess(res.message);
          setDevPreview(null);
        })
        .catch((err) => setError(err?.message || 'Verification failed.'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!EMAIL_RE.test(loginEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.login(loginEmail.trim(), loginPassword);
      setUser(res.user);
      setSession({ session_id: res.session_id, expires_at: res.expires_at });
      setLoginPassword('');
      setDevPreview(null);
      navigate('dashboard');
    } catch (err: any) {
      setError(err?.message || 'Invalid email or password.');
      if (err instanceof ApiError && err.status === 403) {
        setResendEmail(loginEmail.trim());
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (regName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!EMAIL_RE.test(regEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!isStrongPassword(regPassword)) {
      setError('Password does not meet all security requirements below.');
      return;
    }
    if (regPassword !== regConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.register({
        full_name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        confirm_password: regConfirm,
      });
      setResendEmail(regEmail.trim());
      setVerifyToken(res.dev_preview?.verification_token || '');
      setDevPreview(res.dev_preview || null);
      setSuccess(res.message);
      setRegPassword('');
      setRegConfirm('');
      navigate('verify-email', true);
    } catch (err: any) {
      setError(err?.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!verifyToken.trim()) {
      setError('Please paste your verification token.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.verifyEmail(verifyToken.trim());
      setSuccess(res.message);
      setDevPreview(null);
      setVerifyToken('');
      setLoginEmail(res.user.email);
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired verification token.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setSuccess(null);
    if (!EMAIL_RE.test(resendEmail.trim())) {
      setError('Enter your registered email to resend a verification link.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.resendVerification(resendEmail.trim());
      setSuccess(res.message);
      if (res.dev_preview) {
        setDevPreview(res.dev_preview);
        setVerifyToken(res.dev_preview.verification_token || '');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not resend verification link.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!EMAIL_RE.test(forgotEmail.trim())) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(forgotEmail.trim());
      setResetEmail(forgotEmail.trim());
      setDevPreview(res.dev_preview || null);
      if (res.dev_preview?.reset_token) setResetToken(res.dev_preview.reset_token);
      if (res.dev_preview?.otp) setResetOtp(res.dev_preview.otp);
      setSuccess(res.message);
      navigate('reset-password', true);
    } catch (err: any) {
      setError(err?.message || 'Unable to process request.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (resetMode === 'token' && !resetToken.trim()) {
      setError('Please enter the reset token from your email.');
      return;
    }
    if (resetMode === 'otp' && (!EMAIL_RE.test(resetEmail.trim()) || resetOtp.trim().length !== 6)) {
      setError('Enter your registered email and 6-digit OTP.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setError('New password does not meet all security requirements.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.resetPassword(
        resetMode === 'token'
          ? { token: resetToken.trim(), new_password: newPassword, confirm_password: confirmNewPassword }
          : {
              email: resetEmail.trim(),
              otp: resetOtp.trim(),
              new_password: newPassword,
              confirm_password: confirmNewPassword,
            },
      );
      setSuccess(res.message);
      setDevPreview(null);
      setNewPassword('');
      setConfirmNewPassword('');
      setResetOtp('');
      setResetToken('');
      setLoginEmail(resetEmail.trim());
      navigate('login', true);
    } catch (err: any) {
      setError(err?.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    setError(null);
    try {
      await authApi.logout();
    } finally {
      setConfirmLogoutOpen(false);
      setUser(null);
      setSession(null);
      setLoading(false);
      setSuccess('You have been signed out and your session was invalidated.');
      navigate('login', true);
    }
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
          Checking active session…
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      {/* Brand Header */}
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
            CoolMatch Auth Portal
          </h1>
          <p className="text-xs text-slate-500">Standalone FastAPI · bcrypt · Sessions · Rate Limited</p>
        </div>
      </div>

      {/* Main Card */}
      <div
        className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/6 ${
          page === 'dashboard' ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        {/* Status Banners */}
        {(error || success) && (
          <div className="space-y-2 border-b border-slate-100 px-6 pt-5 pb-1">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}
          </div>
        )}

        {/* Dev Preview Inbox Banner (local dev only) */}
        {devPreview && (
          <div className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[11px] text-amber-900">
            <div className="font-bold uppercase tracking-wide text-amber-800">
              Dev Email Preview (SMTP-ready hook)
            </div>
            {devPreview.otp && (
              <div className="mt-1 font-mono-num">
                6-digit OTP: <strong className="text-sm">{devPreview.otp}</strong>
              </div>
            )}
            {devPreview.verification_token && (
              <div className="mt-1 break-all font-mono-num">
                Verify Token: <strong>{devPreview.verification_token}</strong>
              </div>
            )}
            {devPreview.reset_token && (
              <div className="mt-1 break-all font-mono-num">
                Reset Token: <strong>{devPreview.reset_token}</strong>
              </div>
            )}
          </div>
        )}

        {/* ---------- SIGN IN PAGE ---------- */}
        {page === 'login' && (
          <div className="p-6">
            <h2 className="text-xl font-extrabold text-slate-900">Sign In</h2>
            <p className="mt-1 text-xs text-slate-500">
              Access your protected dashboard with a verified account.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Email</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Password</span>
                  <button
                    type="button"
                    onClick={() => navigate('forgot-password')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-10 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label="Toggle password visibility"
                  >
                    {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                id="login-submit"
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{loading ? 'Verifying…' : 'Sign In'}</span>
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <button
                type="button"
                onClick={() => navigate('register')}
                className="font-semibold text-teal-700 hover:underline"
              >
                Create an account →
              </button>
              <button
                type="button"
                onClick={() => navigate('verify-email')}
                className="text-slate-500 hover:text-slate-800 hover:underline"
              >
                Verify email
              </button>
            </div>
          </div>
        )}

        {/* ---------- CREATE ACCOUNT PAGE ---------- */}
        {page === 'register' && (
          <div className="p-6">
            <h2 className="text-xl font-extrabold text-slate-900">Create Account</h2>
            <p className="mt-1 text-xs text-slate-500">
              Passwords are hashed with bcrypt. Email verification is required before sign-in.
            </p>

            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Full Name</span>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-name"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Anjana Rajesh"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Email</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Password</span>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-password"
                    type={showRegPw ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Strong password"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-10 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPw((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  >
                    {showRegPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              {/* Password Strength Checklist */}
              <div className="grid grid-cols-1 gap-1 rounded-xl bg-slate-50 p-3 text-[11px] border border-slate-200/70">
                {passwordChecks(regPassword).map((c) => (
                  <div
                    key={c.label}
                    className={`flex items-center gap-1.5 font-medium ${
                      c.ok ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className={`h-3.5 w-3.5 ${c.ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                    {c.label}
                  </div>
                ))}
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password</span>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </label>

              <button
                id="reg-submit"
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                <span>{loading ? 'Creating account…' : 'Create Account'}</span>
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
              Already have an account?{' '}
              <button type="button" onClick={() => navigate('login')} className="font-semibold text-teal-700 hover:underline">
                Sign In
              </button>
            </div>
          </div>
        )}

        {/* ---------- EMAIL VERIFICATION PAGE ---------- */}
        {page === 'verify-email' && (
          <div className="p-6">
            <div className="flex items-center gap-2">
              <MailCheck className="h-5 w-5 text-teal-700" />
              <h2 className="text-xl font-extrabold text-slate-900">Verify Email</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Paste your single-use verification token (valid for 24 hours) to activate your account.
            </p>

            <form onSubmit={handleVerifyEmail} className="mt-5 space-y-3.5">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Verification Token</span>
                <input
                  id="verify-token-input"
                  required
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Paste verification token"
                  className="font-mono-num w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </label>

              <button
                id="verify-submit"
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Verify Email Address</span>
              </button>
            </form>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
              <div className="text-xs font-semibold text-slate-600">Need a new link?</div>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Registered email"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={loading}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Resend
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate('login')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
              </button>
            </div>
          </div>
        )}

        {/* ---------- FORGOT PASSWORD PAGE ---------- */}
        {page === 'forgot-password' && (
          <div className="p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-teal-700" />
              <h2 className="text-xl font-extrabold text-slate-900">Forgot Password</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Enter your registered email to receive a time-limited reset link and 6-digit OTP.
            </p>

            <form onSubmit={handleForgotPassword} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Registered Email</span>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </label>

              <button
                id="forgot-submit"
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Send Reset Link & OTP</span>
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
              <button
                type="button"
                onClick={() => navigate('login')}
                className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('reset-password')}
                className="text-slate-500 hover:underline"
              >
                Already have a token/OTP?
              </button>
            </div>
          </div>
        )}

        {/* ---------- RESET PASSWORD PAGE ---------- */}
        {page === 'reset-password' && (
          <div className="p-6">
            <h2 className="text-xl font-extrabold text-slate-900">Reset Password</h2>
            <p className="mt-1 text-xs text-slate-500">
              Verify with your 6-digit OTP or reset link token. All existing sessions will be signed out.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setResetMode('otp')}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  resetMode === 'otp' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                6-Digit OTP
              </button>
              <button
                type="button"
                onClick={() => setResetMode('token')}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  resetMode === 'token' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Reset Link Token
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
              {resetMode === 'otp' ? (
                <>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">Email</span>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">6-Digit OTP</span>
                    <input
                      required
                      maxLength={6}
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="font-mono-num w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tracking-widest focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </label>
                </>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Reset Token</span>
                  <input
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </label>
              )}

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">New Password</span>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Confirm New Password</span>
                <input
                  type="password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => navigate('login')}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </button>
          </div>
        )}

        {/* ---------- PROTECTED DASHBOARD ---------- */}
        {page === 'dashboard' && user && (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Authenticated Session Active
                </span>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                  Welcome, {user.full_name}
                </h2>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
              <button
                id="dashboard-signout-btn"
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
                <div className="font-semibold text-slate-500">User ID</div>
                <div className="mt-1 font-mono-num font-bold text-slate-900 break-all">{user.user_id}</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
                <div className="font-semibold text-slate-500">Email Verification</div>
                <div className="mt-1 font-bold text-emerald-700">
                  {user.is_verified ? 'Verified' : 'Unverified'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
                <div className="font-semibold text-slate-500">Created At</div>
                <div className="mt-1 font-mono-num text-slate-800">{user.created_at.slice(0, 19).replace('T', ' ')} UTC</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
                <div className="font-semibold text-slate-500">Updated At</div>
                <div className="mt-1 font-mono-num text-slate-800">{user.updated_at.slice(0, 19).replace('T', ' ')} UTC</div>
              </div>
              {session && (
                <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3.5 sm:col-span-2">
                  <div className="font-semibold text-teal-800">Active Server Session (HttpOnly Cookie)</div>
                  <div className="mt-1 font-mono-num text-slate-700">
                    ID: {session.session_id} · Expires: {session.expires_at.slice(0, 19).replace('T', ' ')} UTC
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Security Controls
              </h3>
              <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs text-slate-700 sm:grid-cols-2">
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> bcrypt salted password hashing</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Single-use SHA-256 verification links</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> 15-min reset links & 6-digit OTPs</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Server-side session revocation on logout</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> HttpOnly + SameSite=Lax session cookie</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Sliding-window rate limiting (429)</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Confirm Sign Out Modal */}
      {confirmLogoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">Confirm Sign Out</h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Signing out will invalidate your server session and clear your authentication cookie.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                id="confirm-signout-btn"
                type="button"
                onClick={handleLogout}
                disabled={loading}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {loading ? 'Signing out…' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
