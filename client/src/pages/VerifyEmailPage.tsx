import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { resendOtp, verifyEmail } from '../api/workspace';
import { useAuth } from '../context/AuthContext';

interface VerifyEmailLocationState {
  email?: string;
  redirectTo?: string;
  info?: string;
}

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { setSession } = useAuth();

  const state = (location.state as VerifyEmailLocationState | null) ?? {};
  const initialEmail = state.email || searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(
    state.info || (initialEmail ? `We sent a 6-digit verification code to ${initialEmail}.` : '')
  );
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialEmail ? 60 : 0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await verifyEmail({ email: email.trim(), otp: otp.trim() });
      setSession(session);
      const target =
        state.redirectTo && state.redirectTo.startsWith('/') && !state.redirectTo.startsWith('//')
          ? state.redirectTo
          : '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Verification failed' : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError('Enter your email address first');
      return;
    }
    setError('');
    setInfo('');
    setResending(true);
    try {
      const res = await resendOtp(email.trim());
      setInfo(res.message);
      setCooldown(60);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        const retry = Number(err.response.data?.retryAfterSeconds ?? 60);
        setCooldown(Number.isFinite(retry) && retry > 0 ? retry : 60);
      }
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to resend code' : 'Failed to resend code');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6"
      >
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Verify your email</h1>
          <p className="mt-1 text-xs text-slate-400">
            Enter the 6-digit code sent to your inbox. Codes expire in 10 minutes.
          </p>
        </div>

        {info && <p className="rounded bg-indigo-950/60 px-3 py-2 text-xs text-indigo-200">{info}</p>}
        {error && <p className="rounded bg-red-950/60 px-3 py-2 text-sm text-red-300">{error}</p>}

        <input
          type="email"
          required
          placeholder="Work email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
        />

        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={6}
          pattern="\d{6}"
          placeholder="6-digit code"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-slate-100 outline-none focus:border-indigo-500"
        />

        <button
          type="submit"
          disabled={submitting || otp.length !== 6}
          className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitting ? 'Verifying...' : 'Verify & Open Workspace'}
        </button>

        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            className="text-indigo-400 hover:underline disabled:cursor-not-allowed disabled:text-slate-500 disabled:no-underline"
          >
            {resending
              ? 'Sending...'
              : cooldown > 0
                ? `Resend code in ${cooldown}s`
                : 'Resend code'}
          </button>
          <Link to="/login" className="text-slate-400 hover:text-slate-200 hover:underline">
            Back to Sign in
          </Link>
        </div>
      </form>
    </div>
  );
}
