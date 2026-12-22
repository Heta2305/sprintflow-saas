import { Types } from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine((val) => Types.ObjectId.isValid(val), 'Invalid ID');

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export const switchOrgSchema = z.object({
  tenantId: objectIdSchema,
});

export const createInviteSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum(['admin', 'member', 'viewer']),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['owner', 'admin', 'member', 'viewer']),
});

export const acceptInviteSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(8).max(128).optional(),
});

export const verifyBillingSchema = z.object({
  sessionId: z.string().trim().min(1),
});
