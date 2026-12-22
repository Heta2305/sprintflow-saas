import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { AuditLog } from '../models/AuditLog.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { sendPasswordResetEmail, sendVerificationOtpEmail } from '../services/emailService.js';
import { createStrictOrganization, getCookieOptions, signAuthToken } from '../utils/authCookie.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/authSchemas.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashesMatch(providedHash: string, storedHash: string): boolean {
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { name, email, password, organizationName } = parsed.data;

  try {
    const existingUser = await User.findOne({ email }).select('_id').lean();
    if (existingUser) {
      res.status(409).json({ message: 'Email already registered' });
      return;
    }

    const org = await createStrictOrganization(organizationName);
    let createdUserId: string | null = null;

    try {
      const passwordHash = await bcrypt.hash(password, 10);
      const otp = generateOtp();
      const now = new Date();

      const user = await User.create({
        name,
        email,
        passwordHash,
        isEmailVerified: false,
        emailOtpHash: sha256(otp),
        emailOtpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
        emailOtpAttempts: 0,
        emailOtpLastSentAt: now,
        memberships: [{ tenantId: org._id, role: 'owner' }],
      });
      createdUserId = user.id;

      await sendVerificationOtpEmail({
        to: user.email,
        name: user.name,
        otp,
      });

      await AuditLog.create({
        tenantId: org._id,
        actorId: user._id,
        action: 'workspace.created',
        target: org.slug,
      });

      res.status(201).json({
        requiresVerification: true,
        email: user.email,
      });
    } catch (err) {
      if (createdUserId) {
        await User.findByIdAndDelete(createdUserId);
      }
      await Organization.findByIdAndDelete(org._id);
      throw err;
    }
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = verifyEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { email, otp } = parsed.data;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      res.status(400).json({ message: 'Invalid email or verification code' });
      return;
    }

    if (user.isEmailVerified) {
      res.status(400).json({ message: 'Email is already verified. Please sign in.' });
      return;
    }

    if (!user.emailOtpHash || !user.emailOtpExpiresAt || user.emailOtpExpiresAt.getTime() <= Date.now()) {
      res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
      return;
    }

    if (user.emailOtpAttempts >= OTP_MAX_ATTEMPTS) {
      res.status(429).json({ message: 'Too many failed attempts. Please request a new verification code.' });
      return;
    }

    const incomingHash = sha256(otp);
    if (!hashesMatch(incomingHash, user.emailOtpHash)) {
      user.emailOtpAttempts += 1;
      await user.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - user.emailOtpAttempts);
      res.status(400).json({
        message:
          remaining > 0
            ? `Invalid verification code (${remaining} attempt${remaining === 1 ? '' : 's'} left)`
            : 'Too many failed attempts. Please request a new verification code.',
      });
      return;
    }

    const primaryMembership = user.memberships[0];
    if (!primaryMembership) {
      res.status(403).json({ message: 'User has no workspace membership' });
      return;
    }

    const org = await Organization.findById(primaryMembership.tenantId).lean();
    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    user.isEmailVerified = true;
    user.emailOtpHash = undefined;
    user.emailOtpExpiresAt = undefined;
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = undefined;
    await user.save();

    const token = signAuthToken(user.id, org._id.toString());
    res.cookie('token', token, getCookieOptions());
    res.json({
      user: { id: user.id, name: user.name, email: user.email },
      organization: { id: org._id.toString(), name: org.name, slug: org.slug, plan: org.plan },
      role: primaryMembership.role,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = resendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { email } = parsed.data;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      res.json({ message: 'If an unverified account exists for that email, a verification code has been sent.' });
      return;
    }

    if (user.isEmailVerified) {
      res.status(400).json({ message: 'Email is already verified. Please sign in.' });
      return;
    }

    if (user.emailOtpLastSentAt) {
      const elapsed = Date.now() - user.emailOtpLastSentAt.getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        res.status(429).json({
          message: `Please wait ${retryAfterSeconds}s before requesting another code`,
          retryAfterSeconds,
        });
        return;
      }
    }

    const otp = generateOtp();
    const now = new Date();
    user.emailOtpHash = sha256(otp);
    user.emailOtpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = now;
    await user.save();

    await sendVerificationOtpEmail({
      to: user.email,
      name: user.name,
      otp,
    });

    res.json({ message: 'Verification code sent' });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    if (!user.isEmailVerified) {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
        message: 'Please verify your email address before signing in',
      });
      return;
    }

    const primaryMembership = user.memberships[0];
    if (!primaryMembership) {
      res.status(403).json({ message: 'User has no workspace membership' });
      return;
    }

    const org = await Organization.findById(primaryMembership.tenantId).lean();
    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    const token = signAuthToken(user.id, org._id.toString());
    res.cookie('token', token, getCookieOptions());
    res.json({
      user: { id: user.id, name: user.name, email: user.email },
      organization: { id: org._id.toString(), name: org.name, slug: org.slug, plan: org.plan },
      role: primaryMembership.role,
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { email } = parsed.data;

  try {
    const user = await User.findOne({ email });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      user.resetTokenHash = sha256(rawToken);
      user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await user.save();

      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        token: rawToken,
      });
    }

    res.json({
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { token, password } = parsed.data;

  try {
    const tokenHash = sha256(token);
    const user = await User.findOne({
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      res.status(400).json({ message: 'Reset link is invalid or has expired' });
      return;
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetTokenHash = undefined;
    user.resetTokenExpiresAt = undefined;
    await user.save();

    res.json({ message: 'Password has been reset. You can now sign in.' });
  } catch (err) {
    next(err);
  }
}

export function logout(_req: Request, res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
  });
  res.json({ message: 'Logged out' });
}

export async function getCurrentWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.user || !req.tenant) {
    res.status(401).json({ message: 'Unauthorized' });
    return;
  }

  try {
    const [user, org] = await Promise.all([
      User.findById(req.user.userId).select('name email').lean(),
      Organization.findById(req.tenant.tenantId).select('name slug plan').lean(),
    ]);

    if (!user || !org) {
      res.status(404).json({ message: 'Workspace or user not found' });
      return;
    }

    res.json({
      user: { id: user._id.toString(), name: user.name, email: user.email },
      organization: { id: org._id.toString(), name: org.name, slug: org.slug, plan: org.plan },
      role: req.tenant.role,
    });
  } catch (err) {
    next(err);
  }
}
