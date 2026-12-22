import type { NextFunction, Request, Response } from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { createStrictOrganization, getCookieOptions, signAuthToken } from '../utils/authCookie.js';
import { createOrgSchema, switchOrgSchema } from '../validators/phase4Schemas.js';

export async function listUserOrgs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findById(req.user!.userId).select('memberships').lean();
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const tenantIds = user.memberships.map((m) => m.tenantId);
    const orgs = await Organization.find({ _id: { $in: tenantIds } })
      .select('name slug plan')
      .lean();

    const orgById = new Map(orgs.map((o) => [o._id.toString(), o]));
    const organizations = user.memberships
      .map((m) => {
        const org = orgById.get(m.tenantId.toString());
        if (!org) return null;
        return {
          id: org._id.toString(),
          name: org.name,
          slug: org.slug,
          plan: org.plan,
          role: m.role,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    res.json({
      organizations,
      activeTenantId: req.user!.activeTenantId.toString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function createOrg(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = createOrgSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const org = await createStrictOrganization(parsed.data.name);

    try {
      user.memberships.push({ tenantId: org._id, role: 'owner' });
      await user.save();

      await AuditLog.create({
        tenantId: org._id,
        actorId: user._id,
        action: 'workspace.created',
        target: org.slug,
      });

      const token = signAuthToken(user.id, org.id);
      res.cookie('token', token, getCookieOptions());
      res.status(201).json({
        user: { id: user.id, name: user.name, email: user.email },
        organization: { id: org.id, name: org.name, slug: org.slug, plan: org.plan },
        role: 'owner',
      });
    } catch (err) {
      await Organization.findByIdAndDelete(org._id);
      throw err;
    }
  } catch (err) {
    next(err);
  }
}

export async function switchOrg(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = switchOrgSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  try {
    const user = await User.findById(req.user!.userId).select('name email memberships').lean();
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const membership = user.memberships.find((m) => m.tenantId.toString() === parsed.data.tenantId);
    if (!membership) {
      res.status(403).json({ message: 'No access to this workspace' });
      return;
    }

    const org = await Organization.findById(membership.tenantId).select('name slug plan').lean();
    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    const token = signAuthToken(user._id.toString(), org._id.toString());
    res.cookie('token', token, getCookieOptions());
    res.json({
      user: { id: user._id.toString(), name: user.name, email: user.email },
      organization: { id: org._id.toString(), name: org.name, slug: org.slug, plan: org.plan },
      role: membership.role,
    });
  } catch (err) {
    next(err);
  }
}
