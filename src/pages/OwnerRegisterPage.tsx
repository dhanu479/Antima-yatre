import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AntimaYatreEmblem } from '../components/Emblem';

export const OwnerRegisterPage: React.FC = () => {
  const { navigate, registerOwner } = useApp();
  const [token] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('token')?.trim() || '';
  });

  const [checking, setChecking] = useState(true);
  const [registered, setRegistered] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/owner/registration-status?token=${encodeURIComponent(token)}`,
          { method: 'GET', credentials: 'include' }
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        setRegistered(Boolean(data.registered));
        setTokenValid(Boolean(data.tokenValid));
      } catch {
        if (!active) return;
        setTokenValid(false);
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!username.trim() || !email.trim() || !password) {
      setErrorMsg('Please fill in username, email, and password.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await registerOwner({
      token,
      username: username.trim(),
      email: email.trim(),
      password,
    });
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not complete owner registration.');
      return;
    }

    navigate('owner-dashboard');
  };

  return (
    <div className="min-h-screen bg-primary text-on-primary flex flex-col">
      <header className="border-b border-outline/20">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-16 md:h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AntimaYatreEmblem className="w-10 h-10 md:w-11 md:h-11 border border-secondary/60" />
            <span className="font-headline text-lg md:text-xl font-semibold text-on-primary">
              ANTIMA YATRE · Owner Setup
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-1.5 font-body text-sm font-semibold text-brushed-silver hover:text-secondary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Return to Website</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-surface-dark border border-outline/25 rounded-lg p-8 shadow-xl flex flex-col gap-6">
          <div className="flex flex-col items-center text-center gap-3">
            <AntimaYatreEmblem className="w-16 h-16 border-2 border-secondary/70" />
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center justify-center gap-1.5 font-body text-xs font-semibold tracking-wide uppercase text-secondary">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>One-Time Owner Registration</span>
              </span>
              <h1 className="font-headline text-2xl md:text-3xl font-semibold text-on-primary">
                {checking
                  ? 'Verifying Setup Link...'
                  : registered
                    ? 'Registration Disabled'
                    : !tokenValid
                      ? 'Invalid Setup Link'
                      : 'Create Owner Account'}
              </h1>
            </div>
          </div>

          {checking ? (
            <p className="font-body text-sm text-brushed-silver text-center">
              Checking one-time registration link status...
            </p>
          ) : registered ? (
            <div className="flex flex-col gap-4 text-center">
              <div className="rounded border border-outline/30 bg-primary p-4 flex flex-col items-center gap-2">
                <ShieldAlert className="w-6 h-6 text-secondary" aria-hidden="true" />
                <p className="font-body text-sm text-brushed-silver leading-relaxed">
                  An Owner account has already been registered. First-time registration is permanently disabled for security.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('owner-login')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Go to Owner Sign In</span>
              </button>
            </div>
          ) : !tokenValid ? (
            <div className="flex flex-col gap-4 text-center">
              <div className="rounded border border-red-400/40 bg-red-950/60 p-4 font-body text-sm text-red-100 leading-relaxed">
                This one-time Owner registration link is missing, invalid, or expired. Check the server startup console for the valid one-time setup link.
              </div>
              <button
                type="button"
                onClick={() => navigate('owner-login')}
                className="w-full px-5 py-2.5 rounded border border-outline/30 bg-primary text-on-primary hover:border-secondary font-body font-semibold text-sm transition-colors"
              >
                Go to Owner Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <p className="font-body text-xs text-brushed-silver text-center leading-relaxed">
                Create the single Business Owner account for ANTIMA YATRE. Registration will automatically lock after setup.
              </p>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Owner Username
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. antima_owner"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Owner Email
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@domain.com"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Password (min. 8 characters)
                </span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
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

              <label className="flex flex-col gap-1.5">
                <span className="font-body text-xs font-semibold text-brushed-silver">
                  Confirm Password
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded border border-outline/30 bg-primary px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
              </label>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 font-body text-xs text-red-100"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Creating Owner Account...' : 'Create Owner Account'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
