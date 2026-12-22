import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { resetPassword } from '../api/workspace';

export function ResetPasswordPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      setError('Invalid password reset link');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await resetPassword({ token, password });
      setSuccess(res.message);
      window.setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Password reset failed' : 'Password reset failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6"
      >
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Choose a new password</h1>
          <p className="mt-1 text-xs text-slate-400">
            Enter a new password of at least 8 characters for your SprintFlow account.
          </p>
        </div>

        {success && <p className="rounded bg-emerald-950/60 px-3 py-2 text-xs text-emerald-300">{success}</p>}
        {error && <p className="rounded bg-red-950/60 px-3 py-2 text-sm text-red-300">{error}</p>}

        <input
          type="password"
          required
          minLength={8}
          placeholder="New password (min 8 chars)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
        />

        <input
          type="password"
          required
          minLength={8}
          placeholder="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
        />

        <button
          type="submit"
          disabled={submitting || !token}
          className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitting ? 'Updating...' : 'Reset password'}
        </button>

        <p className="text-center text-xs text-slate-400">
          <Link to="/login" className="text-indigo-400 hover:underline">
            Back to Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
