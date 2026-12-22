import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { acceptInvite, fetchInviteDetails } from '../api/workspace';
import { useAuth } from '../context/AuthContext';
import type { InviteDetails } from '../types/workspace';

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { session, loading: authLoading, logout, setSession } = useAuth();

  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [needsLoginRedirect, setNeedsLoginRedirect] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid invite link');
      setLoading(false);
      return;
    }

    let active = true;
    fetchInviteDetails(token)
      .then((data) => {
        if (active) setInvite(data);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Invite is invalid or expired' : 'Invite is invalid or expired');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleAcceptLoggedIn() {
    if (!token) return;
    setError('');
    setSubmitting(true);
    try {
      const nextSession = await acceptInvite(token);
      setSession(nextSession);
      navigate('/', { replace: true });
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to accept invite' : 'Failed to accept invite');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOutAndSwitch() {
    setError('');
    setSubmitting(true);
    try {
      await logout();
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to sign out' : 'Failed to sign out');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptNewUser(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setNeedsLoginRedirect(false);
    setSubmitting(true);
    try {
      const nextSession = await acceptInvite(token, { name, password });
      setSession(nextSession);
      navigate('/', { replace: true });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setNeedsLoginRedirect(true);
      }
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to join workspace' : 'Failed to join workspace');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading invitation...
      </div>
    );
  }

  if (!invite) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-semibold text-slate-100">Invitation Unavailable</h1>
          <p className="text-sm text-red-300">{error || 'This invite link is invalid or has expired.'}</p>
          <Link to="/login" className="inline-block text-xs font-medium text-indigo-400 hover:underline">
            Go to Sign in
          </Link>
        </div>
      </div>
    );
  }

  const loginRedirect = `/login?redirect=${encodeURIComponent(`/invite/${token ?? ''}`)}`;
  const emailMismatch =
    Boolean(session) && session!.user.email.toLowerCase() !== invite.email.toLowerCase();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Workspace Invite</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-100">Join {invite.organization.name}</h1>
          <p className="mt-1 text-xs text-slate-400">
            Invited email: <span className="text-slate-200">{invite.email}</span> · Role:{' '}
            <span className="font-medium text-indigo-300">{invite.role}</span>
          </p>
        </div>

        {error && (
          <div className="space-y-2 rounded-lg border border-red-900/60 bg-red-950/60 px-3 py-2 text-xs text-red-300">
            <p>{error}</p>
            {needsLoginRedirect && (
              <Link to={loginRedirect} className="inline-block font-medium text-indigo-300 hover:underline">
                Sign in with {invite.email} →
              </Link>
            )}
          </div>
        )}

        {session ? (
          emailMismatch ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-800/70 bg-amber-950/50 p-3 text-xs text-amber-200">
                <p className="font-semibold text-amber-100">Email mismatch</p>
                <p className="mt-1 leading-relaxed">
                  You are signed in as <strong>{session.user.email}</strong>, but this invite was sent to{' '}
                  <strong>{invite.email}</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSignOutAndSwitch()}
                className="w-full rounded-lg bg-amber-600 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
              >
                {submitting ? 'Signing out...' : `Sign out & accept as ${invite.email}`}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300">
                Signed in as <strong>{session.user.email}</strong>
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleAcceptLoggedIn()}
                className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting ? 'Joining...' : 'Accept & Join Workspace'}
              </button>
            </div>
          )
        ) : (
          <form onSubmit={handleAcceptNewUser} className="space-y-3">
            <input
              type="text"
              required
              minLength={2}
              placeholder="Your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Create password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Creating account...' : 'Create Account & Join'}
            </button>
            <p className="pt-1 text-center text-xs text-slate-400">
              Already have an account?{' '}
              <Link to={loginRedirect} className="text-indigo-400 hover:underline">
                Sign in to accept
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
