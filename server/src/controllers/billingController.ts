import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { env, getDodoBaseUrl } from '../config/env.js';
import { FREE_PLAN_MONITOR_LIMIT, FREE_PLAN_PROJECT_LIMIT } from '../config/plans.js';
import { AuditLog } from '../models/AuditLog.js';
import { Monitor } from '../models/Monitor.js';
import { Organization } from '../models/Organization.js';
import { Payment, type IPayment } from '../models/Payment.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { verifyBillingSchema } from '../validators/phase4Schemas.js';

const WEBHOOK_TOLERANCE_SECONDS = 300;

interface DodoCheckoutCreateResponse {
  session_id: string;
  checkout_url: string;
}

interface DodoCheckoutSessionResponse {
  session_id?: string;
  payment_id?: string | null;
  payment_status?: string | null;
  total_amount?: number | null;
  amount?: number | null;
  currency?: string | null;
}

interface DodoPaymentResponse {
  payment_id?: string;
  status?: string | null;
  total_amount?: number | null;
  currency?: string | null;
}

interface DodoWebhookEvent {
  type?: string;
  data?: {
    payment_id?: string;
    checkout_session_id?: string;
    total_amount?: number;
    amount?: number;
    currency?: string;
    metadata?: Record<string, string | undefined>;
  };
}

function serializePayment(payment: IPayment | (Record<string, unknown> & { _id: Types.ObjectId })) {
  const doc = payment as Record<string, unknown>;
  return {
    id: String(doc._id),
    sessionId: String(doc.sessionId),
    dodoPaymentId: doc.dodoPaymentId ? String(doc.dodoPaymentId) : undefined,
    amount: typeof doc.amount === 'number' ? doc.amount : undefined,
    currency: typeof doc.currency === 'string' ? doc.currency : 'INR',
    plan: doc.plan === 'pro' ? 'pro' : 'pro',
    status: doc.status as 'created' | 'paid' | 'failed',
    paidAt: doc.paidAt ? new Date(doc.paidAt as Date | string).toISOString() : undefined,
    createdAt: doc.createdAt ? new Date(doc.createdAt as Date | string).toISOString() : undefined,
  };
}

function verifyStandardWebhookSignature(
  rawBody: string,
  webhookId: string,
  webhookTimestamp: string,
  webhookSignature: string,
  secret: string
): boolean {
  const ts = Number(webhookTimestamp);
  if (!Number.isFinite(ts)) return false;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const rawSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const key = Buffer.from(rawSecret, 'base64');
  if (key.length === 0) return false;

  const signedPayload = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expectedSig = crypto.createHmac('sha256', key).update(signedPayload).digest('base64');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  const candidates = webhookSignature.trim().split(/\s+/);
  for (const entry of candidates) {
    if (!entry.startsWith('v1,')) continue;
    const providedSig = entry.slice(3);
    const providedBuf = Buffer.from(providedSig, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return true;
    }
  }

  return false;
}

export async function getBillingStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;

  try {
    const [org, projectCount, monitorCount, memberCount] = await Promise.all([
      Organization.findById(tenantId).select('plan').lean(),
      Project.countDocuments({ tenantId }),
      Monitor.countDocuments({ tenantId }),
      User.countDocuments({ 'memberships.tenantId': tenantId }),
    ]);

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    const isPro = org.plan === 'pro';
    res.json({
      plan: org.plan,
      limits: {
        projects: isPro ? null : FREE_PLAN_PROJECT_LIMIT,
        monitors: isPro ? null : FREE_PLAN_MONITOR_LIMIT,
      },
      usage: {
        projects: projectCount,
        monitors: monitorCount,
        members: memberCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createCheckoutSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!env.DODO_PAYMENTS_API_KEY || !env.DODO_PRO_PRODUCT_ID) {
    res.status(503).json({ message: 'Billing provider is not configured' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const userId = req.user!.userId;

  try {
    const [org, user] = await Promise.all([
      Organization.findById(tenantId).select('plan').lean(),
      User.findById(userId).select('email name').lean(),
    ]);

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    if (org.plan === 'pro') {
      res.status(409).json({ message: 'Workspace is already on the Pro plan' });
      return;
    }

    const dodoRes = await fetch(`${getDodoBaseUrl()}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.DODO_PAYMENTS_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_cart: [{ product_id: env.DODO_PRO_PRODUCT_ID, quantity: 1 }],
        customer: { email: user.email, name: user.name },
        return_url: `${env.CLIENT_URL}/`,
        cancel_url: `${env.CLIENT_URL}/?billing=cancel`,
        metadata: {
          tenantId: String(tenantId),
          userId: String(user._id),
          plan: 'pro',
        },
      }),
    });

    if (!dodoRes.ok) {
      const errorText = await dodoRes.text().catch(() => '');
      res.status(502).json({
        message: 'Failed to create checkout session with Dodo Payments',
        ...(errorText ? { detail: errorText.slice(0, 300) } : {}),
      });
      return;
    }

    const data = (await dodoRes.json()) as DodoCheckoutCreateResponse;
    if (!data.session_id || !data.checkout_url) {
      res.status(502).json({ message: 'Invalid checkout session response from Dodo Payments' });
      return;
    }

    await Payment.create({
      tenantId,
      userId: user._id,
      sessionId: data.session_id,
      plan: 'pro',
      status: 'created',
    });

    res.json({
      sessionId: data.session_id,
      checkoutUrl: data.checkout_url,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyCheckout(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!env.DODO_PAYMENTS_API_KEY) {
    res.status(503).json({ message: 'Billing provider is not configured' });
    return;
  }

  const parsed = verifyBillingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;
  const { sessionId } = parsed.data;

  try {
    const payment = await Payment.findOne({ sessionId, tenantId });
    if (!payment) {
      res.status(404).json({ message: 'Payment session not found for this workspace' });
      return;
    }

    if (payment.status === 'paid') {
      const org = await Organization.findById(tenantId).select('name slug plan').lean();
      if (!org) {
        res.status(404).json({ message: 'Workspace not found' });
        return;
      }

      res.json({
        status: 'paid',
        organization: {
          id: String(org._id),
          name: org.name,
          slug: org.slug,
          plan: org.plan,
        },
        payment: serializePayment(payment),
      });
      return;
    }

    const sessionRes = await fetch(`${getDodoBaseUrl()}/checkouts/${encodeURIComponent(sessionId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${env.DODO_PAYMENTS_API_KEY}`,
      },
    });

    if (!sessionRes.ok) {
      res.status(502).json({ message: 'Unable to verify checkout session with Dodo Payments' });
      return;
    }

    const checkoutData = (await sessionRes.json()) as DodoCheckoutSessionResponse;
    const paymentStatus = checkoutData.payment_status ?? null;
    const paymentId = checkoutData.payment_id ?? undefined;

    if (paymentStatus === 'succeeded' || paymentStatus === 'active') {
      let amount = typeof checkoutData.total_amount === 'number'
        ? checkoutData.total_amount
        : typeof checkoutData.amount === 'number'
          ? checkoutData.amount
          : payment.amount;
      let currency = checkoutData.currency || payment.currency || 'INR';

      // Best-effort payment detail lookup; ignore 403/errors if key lacks payment read scope
      if (paymentId) {
        try {
          const payRes = await fetch(`${getDodoBaseUrl()}/payments/${encodeURIComponent(paymentId)}`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${env.DODO_PAYMENTS_API_KEY}`,
            },
          });
          if (payRes.ok) {
            const payData = (await payRes.json()) as DodoPaymentResponse;
            if (typeof payData.total_amount === 'number') amount = payData.total_amount;
            if (payData.currency) currency = payData.currency;
          }
        } catch {
          // Ignore secondary lookup failures
        }
      }

      payment.status = 'paid';
      if (paymentId) payment.dodoPaymentId = paymentId;
      if (typeof amount === 'number') payment.amount = amount;
      payment.currency = currency;
      payment.paidAt = payment.paidAt ?? new Date();
      await payment.save();

      const org = await Organization.findByIdAndUpdate(
        tenantId,
        { plan: 'pro' },
        { new: true }
      ).select('name slug plan');

      if (!org) {
        res.status(404).json({ message: 'Workspace not found' });
        return;
      }

      await AuditLog.create({
        tenantId,
        actorId,
        action: 'billing.upgraded',
        target: `${org.slug} -> pro (${sessionId})`,
      });

      res.json({
        status: 'paid',
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          plan: org.plan,
        },
        payment: serializePayment(payment),
      });
      return;
    }

    if (paymentStatus === 'failed' || paymentStatus === 'cancelled' || paymentStatus === 'expired') {
      payment.status = 'failed';
      await payment.save();
      res.json({ status: 'failed', payment: serializePayment(payment) });
      return;
    }

    res.json({ status: 'pending', payment: serializePayment(payment) });
  } catch (err) {
    next(err);
  }
}

export async function handleDodoWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!env.DODO_PAYMENTS_WEBHOOK_KEY) {
    res.status(503).json({ message: 'Webhook verification key is not configured' });
    return;
  }

  const webhookId = req.header('webhook-id');
  const webhookTimestamp = req.header('webhook-timestamp');
  const webhookSignature = req.header('webhook-signature');

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    res.status(400).json({ message: 'Missing Standard Webhooks headers' });
    return;
  }

  const rawBody = Buffer.isBuffer(req.body)
    ? req.body.toString('utf8')
    : typeof req.body === 'string'
      ? req.body
      : '';

  if (
    !rawBody ||
    !verifyStandardWebhookSignature(
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      env.DODO_PAYMENTS_WEBHOOK_KEY
    )
  ) {
    res.status(401).json({ message: 'Invalid webhook signature' });
    return;
  }

  let event: DodoWebhookEvent;
  try {
    event = JSON.parse(rawBody) as DodoWebhookEvent;
  } catch {
    res.status(400).json({ message: 'Invalid JSON payload' });
    return;
  }

  try {
    const existingWebhookPayment = await Payment.findOne({ webhookEventId: webhookId }).select('_id').lean();
    if (existingWebhookPayment) {
      res.json({ received: true, duplicate: true });
      return;
    }

    const data = event.data ?? {};
    const dodoPaymentId = data.payment_id;
    const sessionId = data.checkout_session_id;
    const metadataTenantId = data.metadata?.tenantId;
    const metadataUserId = data.metadata?.userId;

    const matchClauses: Record<string, unknown>[] = [];
    if (sessionId) matchClauses.push({ sessionId });
    if (dodoPaymentId) matchClauses.push({ dodoPaymentId });

    const existingPayment = matchClauses.length > 0
      ? await Payment.findOne({ $or: matchClauses })
      : null;

    const resolvedTenantId =
      existingPayment?.tenantId?.toString() ??
      (metadataTenantId && Types.ObjectId.isValid(metadataTenantId) ? metadataTenantId : undefined);

    if (!resolvedTenantId) {
      res.json({ received: true, ignored: true });
      return;
    }

    const tenantObjectId = new Types.ObjectId(resolvedTenantId);

    if (event.type === 'payment.succeeded' || event.type === 'subscription.active') {
      const wasAlreadyPaid = existingPayment?.status === 'paid';
      const amount = typeof data.total_amount === 'number'
        ? data.total_amount
        : typeof data.amount === 'number'
          ? data.amount
          : undefined;

      if (existingPayment) {
        existingPayment.status = 'paid';
        existingPayment.webhookEventId = webhookId;
        if (dodoPaymentId) existingPayment.dodoPaymentId = dodoPaymentId;
        if (typeof amount === 'number') existingPayment.amount = amount;
        if (data.currency) existingPayment.currency = data.currency;
        existingPayment.paidAt = existingPayment.paidAt ?? new Date();
        await existingPayment.save();
      } else {
        let userObjectId: Types.ObjectId | undefined =
          metadataUserId && Types.ObjectId.isValid(metadataUserId)
            ? new Types.ObjectId(metadataUserId)
            : undefined;

        if (!userObjectId) {
          const owner = await User.findOne({
            memberships: { $elemMatch: { tenantId: tenantObjectId, role: 'owner' } },
          })
            .select('_id')
            .lean();
          if (owner) userObjectId = owner._id as Types.ObjectId;
        }

        if (userObjectId) {
          await Payment.create({
            tenantId: tenantObjectId,
            userId: userObjectId,
            sessionId: sessionId || `wh_${webhookId}`,
            dodoPaymentId,
            webhookEventId: webhookId,
            amount,
            currency: data.currency || 'INR',
            plan: 'pro',
            status: 'paid',
            paidAt: new Date(),
          });
        }
      }

      const previousOrg = await Organization.findByIdAndUpdate(
        tenantObjectId,
        { plan: 'pro' },
        { new: false }
      ).select('slug plan');

      if (previousOrg && (!wasAlreadyPaid || previousOrg.plan !== 'pro')) {
        await AuditLog.create({
          tenantId: tenantObjectId,
          action: 'billing.upgraded_webhook',
          target: `${previousOrg.slug} -> pro (${dodoPaymentId || sessionId || webhookId})`,
        });
      }
    } else if (event.type === 'subscription.cancelled') {
      const previousOrg = await Organization.findByIdAndUpdate(
        tenantObjectId,
        { plan: 'free' },
        { new: false }
      ).select('slug plan');

      if (previousOrg && previousOrg.plan !== 'free') {
        await AuditLog.create({
          tenantId: tenantObjectId,
          action: 'billing.downgraded_webhook',
          target: `${previousOrg.slug} -> free (${webhookId})`,
        });
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
}

export async function getPaymentHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;

  try {
    const payments = await Payment.find({ tenantId })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    res.json({
      payments: payments.map((p) => serializePayment(p)),
    });
  } catch (err) {
    next(err);
  }
}

export async function downgradePlan(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const org = await Organization.findByIdAndUpdate(
      tenantId,
      { plan: 'free' },
      { new: true }
    ).select('name slug plan');

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'billing.downgraded',
      target: `${org.slug} -> free`,
    });

    res.json({
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        plan: org.plan,
      },
    });
  } catch (err) {
    next(err);
  }
}
