import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { AuditLog } from '../models/AuditLog.js';
import { Invite } from '../models/Invite.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { getCookieOptions, signAuthToken } from '../utils/authCookie.js';
import { acceptInviteSchema } from '../validators/phase4Schemas.js';

function readLoggedInUserId(req: Request): string | null {
  const token = req.cookies?.token as string | undefined;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as { userId?: string };
    return decoded.userId && Types.ObjectId.isValid(decoded.userId) ? decoded.userId : null;
  } catch {
    return null;
  }
}

export async function getInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { token } = req.params;
  if (!token) {
    res.status(404).json({ message: 'Invite not found' });
    return;
  }

  try {
    const invite = await Invite.findOne({ token }).lean();
    if (!invite) {
      res.status(404).json({ message: 'Invite not found' });
      return;
    }

    if (invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      res.status(410).json({ message: 'Invite has expired or already been accepted' });
      return;
    }

    const org = await Organization.findById(invite.tenantId).select('name slug').lean();
    if (!org) {
      res.status(404).json({ message: 'Workspace no longer exists' });
      return;
    }

    res.json({
      organization: { id: org._id.toString(), name: org.name, slug: org.slug },
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { token } = req.params;
  if (!token) {
    res.status(404).json({ message: 'Invite not found' });
    return;
  }

  try {
    const invite = await Invite.findOne({ token });
    if (!invite) {
      res.status(404).json({ message: 'Invite not found' });
      return;
    }

    if (invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      res.status(410).json({ message: 'Invite has expired or already been accepted' });
      return;
    }

    const org = await Organization.findById(invite.tenantId).select('name slug plan').lean();
    if (!org) {
      res.status(404).json({ message: 'Workspace no longer exists' });
      return;
    }

    const loggedInUserId = readLoggedInUserId(req);
    let user = loggedInUserId ? await User.findById(loggedInUserId) : null;
    let effectiveRole = invite.role as 'owner' | 'admin' | 'member' | 'viewer';

    if (user) {
      if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
        res.status(403).json({
          message: `This invite is for ${invite.email}. Sign out first.`,
        });
        return;
      }

      if (!user.isEmailVerified) {
        user.isEmailVerified = true;
      }

      const existingMembership = user.memberships.find((m) => m.tenantId.equals(invite.tenantId));
      if (existingMembership) {
        effectiveRole = existingMembership.role;
      } else {
        user.memberships.push({ tenantId: invite.tenantId, role: invite.role });
      }
      await user.save();
    } else {
      const existingAccount = await User.findOne({ email: invite.email }).select('_id').lean();
      if (existingAccount) {
        res.status(409).json({
          code: 'ACCOUNT_EXISTS',
          message: 'An account with this email already exists. Please sign in first to accept this invite.',
        });
        return;
      }

      const parsed = acceptInviteSchema.safeParse(req.body);
      if (!parsed.success || !parsed.data.name || !parsed.data.password) {
        res.status(400).json({ message: 'Name and password (min 8 chars) are required to create your account' });
        return;
      }

      const passwordHash = await bcrypt.hash(parsed.data.password, 10);
      user = await User.create({
        name: parsed.data.name,
        email: invite.email,
        passwordHash,
        isEmailVerified: true,
        memberships: [{ tenantId: invite.tenantId, role: invite.role }],
      });
    }

    invite.acceptedAt = new Date();
    await invite.save();

    await AuditLog.create({
      tenantId: invite.tenantId,
      actorId: user._id,
      action: 'team.joined',
      target: `${user.email} (${effectiveRole})`,
    });

    const authToken = signAuthToken(user.id, org._id.toString());
    res.cookie('token', authToken, getCookieOptions());
    res.json({
      user: { id: user.id, name: user.name, email: user.email },
      organization: { id: org._id.toString(), name: org.name, slug: org.slug, plan: org.plan },
      role: effectiveRole,
    });
  } catch (err) {
    next(err);
  }
}
