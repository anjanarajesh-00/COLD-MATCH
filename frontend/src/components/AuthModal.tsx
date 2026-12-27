import React, { useState } from 'react';
import { ExternalLink, LogIn, ShieldCheck, X } from 'lucide-react';
import { getStandaloneUrl, isEmbeddedIframe, signInWithGoogle } from '../firebase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSignedIn }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBrowserFallback, setShowBrowserFallback] = useState(() => isEmbeddedIframe());

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      onSignedIn();
      onClose();
    } catch (err: any) {
      const code = String(err?.code || '');
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowBrowserFallback(true);
      }
      setError(err?.message || 'Sign-in could not be completed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <h3 className="text-base font-extrabold text-slate-900">Sign in to CoolMatch</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-200/70 bg-teal-50/60 p-3 text-xs text-teal-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <p>
              Sign in with Google to request cold-storage bookings, unlock accepted operator contacts,
              and manage chamber availability.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            id="google-signin-btn"
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            <span>{busy ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>

          {showBrowserFallback && (
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in Browser to Sign In
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
