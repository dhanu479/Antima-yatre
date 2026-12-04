import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AntimaYatreEmblem } from '../components/Emblem';

type LoginMode = 'login' | 'forgot' | 'reset';

export const OwnerLoginPage: React.FC = () => {
  const { navigate, loginOwner, requestOwnerPasswordReset, resetOwnerPassword } = useApp();

  const [mode, setMode] = useState<LoginMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg('Please enter your owner username or email and password.');
      return;
    }

    setSubmitting(true);
    const result = await loginOwner(identifier.trim(), password);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Invalid owner credentials.');
      return;
    }

    navigate('owner-dashboard');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!resetEmail.trim()) {
      setErrorMsg('Please enter your registered owner email.');
      return;
    }

    setSubmitting(true);
    const result = await requestOwnerPasswordReset(resetEmail.trim());
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not process reset request.');
      return;
    }

    setInfoMsg(
      result.message ||
        'If the email matches the registered owner account, a one-time reset token has been generated.'
    );
    setMode('reset');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!resetToken.trim() || !newPassword) {
      setErrorMsg('Please enter the reset token and your new password.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await resetOwnerPassword(resetToken.trim(), newPassword);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not reset password.');
      return;
    }

    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setInfoMsg(result.message || 'Owner password updated. Please sign in.');
    setMode('login');
  };

  return (
    <div className="min-h-screen bg-primary text-on-primary flex flex-col">
      <header className="border-b border-outline/20">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-16 md:h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AntimaYatreEmblem className="w-10 h-10 md:w-11 md:h-11 border border-secondary/60" />
            <span className="font-headline text-lg md:text-xl font-semibold text-on-primary">
              ANTIMA YATRE · Owner Portal
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('staff')}
              className="font-body text-sm font-semibold text-brushed-silver hover:text-secondary transition-colors"
            >
              Staff Login
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-1.5 font-body text-sm font-semibold text-brushed-silver hover:text-secondary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Return to Website</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-surface-dark border border-outline/25 rounded-lg p-8 shadow-xl flex flex-col gap-6">
          <div className="flex flex-col items-center text-center gap-3">
            <AntimaYatreEmblem className="w-16 h-16 border-2 border-secondary/70" />
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center justify-center gap-1.5 font-body text-xs font-semibold tracking-wide uppercase text-secondary">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Business Owner Access Only</span>
              </span>
              <h1 className="font-headline text-2xl md:text-3xl font-semibold text-on-primary">
                {mode === 'login'
                  ? 'Owner Portal Sign In'
                  : mode === 'forgot'
                    ? 'Forgot Owner Password'
                    : 'Reset Owner Password'}
              </h1>
              <p className="font-body text-sm text-brushed-silver leading-relaxed">
                {mode === 'login'
                  ? 'Sign in with your Owner account to access the Owner Dashboard and manage archived enquiries.'
                  : mode === 'forgot'
                    ? 'Enter your registered owner email to generate a time-limited one-time reset token.'
                    : 'Enter the one-time reset token and choose a new password.'}
              </p>
            </div>
          </div>

          {infoMsg && (
            <div
              role="status"
              className="rounded border border-secondary/40 bg-primary px-3.5 py-2.5 font-body text-xs text-secondary"
            >
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 font-body text-xs text-red-100"
            >
              {errorMsg}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Owner Username or Email
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter owner username or email"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Password
                </span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter owner password"
                    className="w-full rounded border border-outline/30 bg-primary pl-4 pr-11 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 p-1.5 text-brushed-silver hover:text-secondary transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Verifying...' : 'Sign In to Owner Dashboard'}</span>
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('forgot');
                  }}
                  className="font-body text-xs font-semibold text-brushed-silver hover:text-secondary transition-colors"
                >
                  Forgot Password?
                </button>
                <button
                  type="button"
                  onClick={() => navigate('staff')}
                  className="font-body text-xs font-semibold text-brushed-silver hover:text-secondary transition-colors"
                >
                  Coordinator / Staff Portal
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Registered Owner Email
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Enter your registered owner email"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Generating Token...' : 'Request Reset Token'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
                className="font-body text-xs font-semibold text-brushed-silver hover:text-secondary text-center transition-colors"
              >
                Back to Owner Sign In
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  One-Time Reset Token
                </span>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-mono text-xs text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  New Password (min. 8 characters)
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Confirm New Password
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Updating Password...' : 'Update Owner Password'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
                className="font-body text-xs font-semibold text-brushed-silver hover:text-secondary text-center transition-colors"
              >
                Back to Owner Sign In
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
