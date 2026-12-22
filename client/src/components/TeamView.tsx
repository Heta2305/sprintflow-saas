import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import {
  createTeamInvite,
  fetchTeamMembers,
  removeTeamMember,
  revokeTeamInvite,
  updateTeamMemberRole,
} from '../api/workspace';
import { useAuth } from '../context/AuthContext';
import type { MembershipRole } from '../types/auth';
import type { PendingInvite, TeamMember } from '../types/workspace';

const ROLE_BADGE_CLASS: Record<MembershipRole, string> = {
  owner: 'border-amber-700/60 bg-amber-950/60 text-amber-300',
  admin: 'border-indigo-700/60 bg-indigo-950/60 text-indigo-300',
  member: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300',
  viewer: 'border-slate-700 bg-slate-800 text-slate-300',
};

export function TeamView() {
  const { session } = useAuth();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<MembershipRole, 'owner'>>('member');
  const [submitting, setSubmitting] = useState(false);
  const [sentConfirmation, setSentConfirmation] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const role = session?.role;
  const isOwner = role === 'owner';
  const isManager = role === 'owner' || role === 'admin';

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchTeamMembers()
      .then((res) => {
        if (!active) return;
        setMembers(res.members);
        setInvites(res.invites);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load team' : 'Failed to load team');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session?.organization.id]);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSentConfirmation('');
    setSubmitting(true);
    try {
      const res = await createTeamInvite({ email: inviteEmail, role: inviteRole });
      setInvites((prev) => [res.invite, ...prev]);
      setGeneratedUrl(`${window.location.origin}${res.invitePath}`);
      if (res.emailSent) {
        setSentConfirmation(`Invitation email sent to ${res.invite.email}`);
      }
      setInviteEmail('');
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to create invite' : 'Failed to create invite');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    setError('');
    setRevokingId(inviteId);
    try {
      await revokeTeamInvite(inviteId);
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to revoke invite' : 'Failed to revoke invite');
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRoleChange(userId: string, nextRole: MembershipRole) {
    setError('');
    try {
      const updated = await updateTeamMemberRole(userId, nextRole);
      setMembers((prev) => prev.map((m) => (m.id === userId ? updated : m)));
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to update role' : 'Failed to update role');
    }
  }

  async function handleRemove(userId: string) {
    setError('');
    try {
      await removeTeamMember(userId);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to remove member' : 'Failed to remove member');
    }
  }

  async function copyLink(url: string, key: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Copy failed — please copy the link manually.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-100">Team & Roles</h2>
        <p className="mt-1 text-sm text-slate-400">
          Manage workspace members, role-based access, and pending invitations.
        </p>
      </div>

      {error && (
        <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {isManager && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="text-sm font-semibold text-slate-200">Invite Member</h3>
          <form onSubmit={handleInvite} className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input
              type="email"
              required
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<MembershipRole, 'owner'>)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Sending Invite...' : 'Send Invite'}
            </button>
          </form>

          {sentConfirmation && (
            <p className="mt-3 rounded-lg border border-emerald-800/60 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
              {sentConfirmation}
            </p>
          )}

          {generatedUrl && (
            <div className="mt-3 flex flex-col items-start justify-between gap-2 rounded-lg border border-indigo-800/60 bg-indigo-950/30 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-indigo-300">Invite link generated (expires in 48h)</p>
                <p className="truncate font-mono text-xs text-slate-300">{generatedUrl}</p>
              </div>
              <button
                type="button"
                onClick={() => void copyLink(generatedUrl, 'latest')}
                className="shrink-0 rounded-lg border border-indigo-700 bg-indigo-600/20 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-600/40"
              >
                {copiedId === 'latest' ? 'Copied!' : 'Copy URL'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-200">Members ({members.length})</h3>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-slate-400">Loading members...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  {isManager && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {members.map((member) => {
                  const isSelf = member.id === session?.user.id;
                  return (
                    <tr key={member.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-200">
                          {member.name} {isSelf && <span className="text-xs text-slate-500">(you)</span>}
                        </p>
                        <p className="text-xs text-slate-400">{member.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        {isOwner ? (
                          <select
                            value={member.role}
                            onChange={(e) => void handleRoleChange(member.id, e.target.value as MembershipRole)}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                          >
                            <option value="owner">owner</option>
                            <option value="admin">admin</option>
                            <option value="member">member</option>
                            <option value="viewer">viewer</option>
                          </select>
                        ) : (
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE_CLASS[member.role]}`}>
                            {member.role}
                          </span>
                        )}
                      </td>
                      {isManager && (
                        <td className="px-5 py-3 text-right">
                          {member.role !== 'owner' ? (
                            <button
                              type="button"
                              onClick={() => void handleRemove(member.id)}
                              className="rounded border border-red-900/60 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60"
                            >
                              Remove
                            </button>
                          ) : (
                            <span className="text-xs text-slate-600">Protected</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isManager && invites.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 px-5 py-3">
            <h3 className="text-sm font-semibold text-slate-200">Pending Invites ({invites.length})</h3>
          </div>
          <div className="divide-y divide-slate-800">
            {invites.map((inv) => {
              const fullUrl = `${window.location.origin}${inv.invitePath}`;
              return (
                <div key={inv.id} className="flex flex-col justify-between gap-2 px-5 py-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-medium text-slate-200">{inv.email}</p>
                    <p className="text-xs text-slate-400">
                      Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyLink(fullUrl, inv.id)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      {copiedId === inv.id ? 'Copied!' : 'Copy Invite Link'}
                    </button>
                    <button
                      type="button"
                      disabled={revokingId === inv.id}
                      onClick={() => void handleRevokeInvite(inv.id)}
                      className="rounded-lg border border-red-900/60 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950/60 disabled:opacity-50"
                    >
                      {revokingId === inv.id ? 'Revoking...' : 'Revoke'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
