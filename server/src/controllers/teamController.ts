import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { Invite } from '../models/Invite.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { sendWorkspaceInviteEmail } from '../services/emailService.js';
import { createInviteSchema, updateMemberRoleSchema } from '../validators/phase4Schemas.js';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export async function listMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;
  const isManager = req.tenant!.role === 'owner' || req.tenant!.role === 'admin';

  try {
    const [users, pendingInvites] = await Promise.all([
      User.find({ 'memberships.tenantId': tenantId })
        .select('name email memberships createdAt')
        .sort({ createdAt: 1 })
        .lean(),
      isManager
        ? Invite.find({
            tenantId,
            acceptedAt: { $exists: false },
            expiresAt: { $gt: new Date() },
          })
            .select('email role token expiresAt createdAt')
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve([]),
    ]);

    const members = users
      .map((u) => {
        const membership = u.memberships.find((m) => m.tenantId.equals(tenantId));
        if (!membership) return null;
        return {
          id: u._id.toString(),
          name: u.name,
          email: u.email,
          role: membership.role,
          joinedAt: u.createdAt,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    res.json({
      members,
      invites: pendingInvites.map((inv) => ({
        id: inv._id.toString(),
        email: inv.email,
        role: inv.role,
        invitePath: `/invite/${inv.token}`,
        expiresAt: inv.expiresAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = createInviteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;
  const { email, role } = parsed.data;

  try {
    const existingMember = await User.findOne({
      email,
      'memberships.tenantId': tenantId,
    })
      .select('_id')
      .lean();

    if (existingMember) {
      res.status(409).json({ message: 'User is already a member of this workspace' });
      return;
    }

    const existingPendingInvite = await Invite.findOne({
      tenantId,
      email,
      acceptedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    })
      .select('_id')
      .lean();

    if (existingPendingInvite) {
      res.status(409).json({ message: 'An active invite already exists for this email' });
      return;
    }

    const [inviter, org] = await Promise.all([
      User.findById(actorId).select('name email').lean(),
      Organization.findById(tenantId).select('name').lean(),
    ]);

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    const invite = await Invite.create({
      tenantId,
      email,
      role,
      token,
      expiresAt,
    });

    try {
      await sendWorkspaceInviteEmail({
        to: invite.email,
        inviterName: inviter?.name || inviter?.email || 'A workspace admin',
        orgName: org.name,
        role: invite.role,
        token: invite.token,
      });
    } catch (emailErr) {
      await Invite.findByIdAndDelete(invite._id);
      throw emailErr;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'team.invited',
      target: `${email} (${role})`,
    });

    res.status(201).json({
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        invitePath: `/invite/${invite.token}`,
        expiresAt: invite.expiresAt,
      },
      invitePath: `/invite/${invite.token}`,
      emailSent: true,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { userId } = req.params;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    res.status(400).json({ message: 'Invalid user ID' });
    return;
  }

  const parsed = updateMemberRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;
  const newRole = parsed.data.role;

  try {
    const targetUser = await User.findOne({ _id: userId, 'memberships.tenantId': tenantId });
    if (!targetUser) {
      res.status(404).json({ message: 'Member not found in workspace' });
      return;
    }

    const membership = targetUser.memberships.find((m) => m.tenantId.equals(tenantId));
    if (!membership) {
      res.status(404).json({ message: 'Member not found in workspace' });
      return;
    }

    if (membership.role === 'owner' && newRole !== 'owner') {
      const ownerCount = await User.countDocuments({
        memberships: { $elemMatch: { tenantId, role: 'owner' } },
      });
      if (ownerCount <= 1) {
        res.status(400).json({ message: 'Cannot demote the last owner of the workspace' });
        return;
      }
    }

    membership.role = newRole;
    await targetUser.save();

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'team.role_updated',
      target: `${targetUser.email} -> ${newRole}`,
    });

    res.json({
      member: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        role: membership.role,
        joinedAt: targetUser.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { userId } = req.params;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    res.status(400).json({ message: 'Invalid user ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const targetUser = await User.findOne({ _id: userId, 'memberships.tenantId': tenantId });
    if (!targetUser) {
      res.status(404).json({ message: 'Member not found in workspace' });
      return;
    }

    const membership = targetUser.memberships.find((m) => m.tenantId.equals(tenantId));
    if (!membership) {
      res.status(404).json({ message: 'Member not found in workspace' });
      return;
    }

    if (membership.role === 'owner') {
      res.status(403).json({ message: 'Cannot remove a workspace owner' });
      return;
    }

    targetUser.memberships = targetUser.memberships.filter((m) => !m.tenantId.equals(tenantId));
    await targetUser.save();

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'team.member_removed',
      target: targetUser.email,
    });

    res.json({ message: 'Member removed' });
  } catch (err) {
    next(err);
  }
}

export async function revokeInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { inviteId } = req.params;
  if (!inviteId || !Types.ObjectId.isValid(inviteId)) {
    res.status(400).json({ message: 'Invalid invite ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const invite = await Invite.findOneAndDelete({
      _id: inviteId,
      tenantId,
      acceptedAt: { $exists: false },
    }).lean();

    if (!invite) {
      res.status(404).json({ message: 'Pending invite not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'team.invite_revoked',
      target: `${invite.email} (${invite.role})`,
    });

    res.json({ message: 'Invite revoked' });
  } catch (err) {
    next(err);
  }
}
