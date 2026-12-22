import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

type SignupTab = 'owner' | 'invite';

function extractInviteToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/invite\/([^/?#]+)/i);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return trimmed.replace(/^\/+|\/+$/g, '');
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<SignupTab>('owner');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleOwnerSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await register({ name, email, password, organizationName });
      navigate('/verify-email', { state: { email: res.email } });
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Registration failed' : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const token = extractInviteToken(inviteInput);
    if (!token) {
      setError('Please paste a valid invite link or token');
      return;
    }
    navigate(`/invite/${encodeURIComponent(token)}`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Get started with SprintFlow</h1>
          <p className="mt-1 text-xs text-slate-400">
            Choose whether you are creating a new workspace or joining an existing team.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setTab('owner');
              setError('');
            }}
            className={`rounded-md px-3 py-2 transition-colors ${
              tab === 'owner' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Organization (Owner)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('invite');
              setError('');
            }}
            className={`rounded-md px-3 py-2 transition-colors ${
              tab === 'invite' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Join Existing Team
          </button>
        </div>

        {error && <p className="rounded bg-red-950/60 px-3 py-2 text-sm text-red-300">{error}</p>}

        {tab === 'owner' ? (
          <form onSubmit={handleOwnerSubmit} className="space-y-4">
            <input
              type="text"
              required
              minLength={2}
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              required
              minLength={2}
              placeholder="Workspace / Organization name"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="email"
              required
              placeholder="Work email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Creating workspace...' : 'Create workspace & verify email'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <p className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs leading-relaxed text-slate-300">
              Joining as a <strong className="text-slate-100">Member</strong>,{' '}
              <strong className="text-slate-100">Admin</strong>, or{' '}
              <strong className="text-slate-100">Viewer</strong> requires an invitation from your workspace owner or admin. Paste your invite link or token below.
            </p>
            <input
              type="text"
              required
              placeholder="Paste invite link (e.g. .../invite/token) or token"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Continue to Invite
            </button>
          </form>
        )}

        <p className="text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="text-indigo-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
