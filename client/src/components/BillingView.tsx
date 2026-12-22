import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  createBillingCheckout,
  downgradeBillingPlan,
  fetchBillingPayments,
  fetchBillingStatus,
  verifyBillingCheckout,
} from '../api/workspace';
import { useAuth } from '../context/AuthContext';
import type { BillingStatus, PaymentRecord } from '../types/workspace';

const DODO_SESSION_STORAGE_KEY = 'sprintflow_dodo_session_id';

interface BillingBanner {
  tone: 'success' | 'pending' | 'info' | 'error';
  text: string;
}

function formatAmount(amount?: number, currency = 'INR'): string {
  if (typeof amount !== 'number') return '—';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${currency}`;
  }
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : Math.min(100, used * 10);
  const atLimit = limit !== null && used >= limit;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">{label}</span>
        <span className={atLimit ? 'text-amber-300' : 'text-slate-400'}>
          {used} / {limit ?? 'Unlimited'}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${
            limit === null ? 'bg-emerald-500' : atLimit ? 'bg-amber-500' : 'bg-indigo-500'
          }`}
          style={{ width: `${Math.max(used > 0 ? 6 : 0, pct)}%` }}
        />
      </div>
    </div>
  );
}

function PaymentStatusBadge({ status }: { status: PaymentRecord['status'] }) {
  const styles =
    status === 'paid'
      ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300'
      : status === 'failed'
        ? 'border-red-700/60 bg-red-950/60 text-red-300'
        : 'border-amber-700/60 bg-amber-950/60 text-amber-300';

  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${styles}`}>
      {status}
    </span>
  );
}

export function BillingView() {
  const { session, refreshSession, updateOrganization } = useAuth();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<BillingBanner | null>(null);

  const isOwner = session?.role === 'owner';
  const canViewPayments = session?.role === 'owner' || session?.role === 'admin';

  const loadBillingData = useCallback(async () => {
    const [statusData, paymentData] = await Promise.all([
      fetchBillingStatus(),
      canViewPayments ? fetchBillingPayments() : Promise.resolve([]),
    ]);
    setStatus(statusData);
    setPayments(paymentData);
  }, [canViewPayments]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadBillingData()
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load billing status' : 'Failed to load billing status');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadBillingData, session?.organization.id, session?.organization.plan]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const billingState = url.searchParams.get('billing');
    const isCancel = billingState === 'cancel';
    const isReturn =
      billingState === 'return' ||
      url.searchParams.has('payment_id') ||
      url.searchParams.has('subscription_id');

    if (!isCancel && !isReturn) return;

    const cleanBillingQueryParams = () => {
      const cleanUrl = new URL(window.location.href);
      for (const key of ['billing', 'payment_id', 'subscription_id', 'status', 'email']) {
        cleanUrl.searchParams.delete(key);
      }
      window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    };

    if (isCancel) {
      cleanBillingQueryParams();
      sessionStorage.removeItem(DODO_SESSION_STORAGE_KEY);
      setBanner({
        tone: 'info',
        text: 'Checkout was cancelled. No charges were made.',
      });
      return;
    }

    const storedSessionId = sessionStorage.getItem(DODO_SESSION_STORAGE_KEY);
    if (!storedSessionId) {
      cleanBillingQueryParams();
      setBanner({
        tone: 'info',
        text: 'Returned from checkout. Refreshing your workspace billing status.',
      });
      void refreshSession().then(() => loadBillingData()).catch(() => undefined);
      return;
    }

    let active = true;
    setBusy(true);
    setError('');

    verifyBillingCheckout(storedSessionId)
      .then(async (result) => {
        if (!active) return;

        if (result.status === 'paid') {
          sessionStorage.removeItem(DODO_SESSION_STORAGE_KEY);
          if (result.organization) {
            updateOrganization(result.organization);
          }
          await refreshSession();
          await loadBillingData();
          if (active) {
            setBanner({
              tone: 'success',
              text: 'Payment verified! Your workspace has been upgraded to the Pro plan.',
            });
          }
        } else if (result.status === 'failed') {
          sessionStorage.removeItem(DODO_SESSION_STORAGE_KEY);
          await loadBillingData();
          if (active) {
            setBanner({
              tone: 'error',
              text: 'Payment did not succeed. You have not been upgraded.',
            });
          }
        } else {
          await loadBillingData();
          if (active) {
            setBanner({
              tone: 'pending',
              text: 'Payment is still processing. Your plan will activate automatically once confirmed.',
            });
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to verify payment' : 'Failed to verify payment');
        }
      })
      .finally(() => {
        if (active) {
          cleanBillingQueryParams();
          setBusy(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadBillingData, refreshSession, updateOrganization]);

  async function handleStartUpgrade() {
    setError('');
    setBanner(null);
    setBusy(true);
    try {
      const { sessionId, checkoutUrl } = await createBillingCheckout();
      sessionStorage.setItem(DODO_SESSION_STORAGE_KEY, sessionId);
      window.location.href = checkoutUrl;
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to start checkout' : 'Failed to start checkout');
      setBusy(false);
    }
  }

  async function handleDowngrade() {
    setError('');
    setBanner(null);
    setBusy(true);
    try {
      const updatedOrg = await downgradeBillingPlan();
      updateOrganization(updatedOrg);
      await loadBillingData();
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Downgrade failed' : 'Downgrade failed');
    } finally {
      setBusy(false);
    }
  }

  const isPro = status?.plan === 'pro';

  const bannerClasses =
    banner?.tone === 'success'
      ? 'border-emerald-800/60 bg-emerald-950/50 text-emerald-300'
      : banner?.tone === 'pending'
        ? 'border-amber-800/60 bg-amber-950/50 text-amber-300'
        : banner?.tone === 'error'
          ? 'border-red-900/60 bg-red-950/50 text-red-300'
          : 'border-slate-700 bg-slate-900 text-slate-300';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Billing & Plan</h2>
          <p className="mt-1 text-sm text-slate-400">
            Track workspace resource usage and upgrade to unlock unlimited capacity.
          </p>
        </div>
        {status && (
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
              isPro
                ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-300'
            }`}
          >
            {status.plan} Plan
          </span>
        )}
      </div>

      {banner && (
        <p className={`rounded-lg border px-3 py-2 text-sm ${bannerClasses}`}>
          {banner.text}
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {loading || !status ? (
        <p className="text-sm text-slate-400">Loading billing details...</p>
      ) : (
        <>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">Current Usage</h3>
              <span className="text-xs text-slate-400">{status.usage.members} team member(s)</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <UsageBar label="Projects" used={status.usage.projects} limit={status.limits.projects} />
              <UsageBar label="Uptime Monitors" used={status.usage.monitors} limit={status.limits.monitors} />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className={`rounded-xl border p-5 ${!isPro ? 'border-indigo-500/70 bg-slate-900' : 'border-slate-800 bg-slate-900/60'}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-100">Free</h3>
                <span className="text-lg font-bold text-slate-200">$0</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">For small teams getting started.</p>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li>Up to 3 Projects</li>
                <li>Up to 3 Uptime Monitors</li>
                <li>Support Portal & Audit Logs</li>
              </ul>
              {isPro && isOwner && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDowngrade()}
                  className="mt-5 w-full rounded-lg border border-slate-700 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? 'Updating...' : 'Switch to Free'}
                </button>
              )}
            </div>

            <div className={`rounded-xl border p-5 ${isPro ? 'border-emerald-500/70 bg-slate-900' : 'border-slate-800 bg-slate-900'}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-100">Pro</h3>
                <span className="text-lg font-bold text-slate-100">₹2,900/mo</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">For scaling engineering & support teams.</p>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li>Unlimited Projects</li>
                <li>Unlimited Uptime Monitors</li>
                <li>Full Team RBAC & AI Task Generation</li>
              </ul>
              {!isPro ? (
                isOwner ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartUpgrade()}
                    className="mt-5 w-full rounded-lg bg-indigo-600 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {busy ? 'Redirecting to checkout...' : 'Upgrade to Pro'}
                  </button>
                ) : (
                  <p className="mt-5 text-xs text-slate-500">Only the workspace owner can upgrade plans.</p>
                )
              ) : (
                <div className="mt-5 rounded-lg border border-emerald-800/60 bg-emerald-950/30 py-2 text-center text-xs font-medium text-emerald-300">
                  Active Plan
                </div>
              )}
            </div>
          </div>

          {canViewPayments && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-200">Payment History</h3>
              {payments.length === 0 ? (
                <p className="text-xs text-slate-500">No payment sessions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Session / Payment ID</th>
                        <th className="py-2 pr-4 font-medium">Amount</th>
                        <th className="py-2 pr-4 font-medium">Status</th>
                        <th className="py-2 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-300">
                      {payments.map((payment) => {
                        const displayId = payment.dodoPaymentId || payment.sessionId;
                        return (
                          <tr key={payment.id}>
                            <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-300" title={displayId}>
                              {displayId}
                            </td>
                            <td className="py-2.5 pr-4">{formatAmount(payment.amount, payment.currency)}</td>
                            <td className="py-2.5 pr-4">
                              <PaymentStatusBadge status={payment.status} />
                            </td>
                            <td className="py-2.5 text-slate-400">
                              {formatDate(payment.paidAt || payment.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
