import type { CookieOptions } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Organization, type IOrganization } from '../models/Organization.js';
import { AppError } from './errors.js';

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function getCookieOptions(): CookieOptions {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: COOKIE_MAX_AGE_MS,
  };
}

export function signAuthToken(userId: string, activeTenantId: string): string {
  return jwt.sign({ userId, activeTenantId }, env.JWT_SECRET, { expiresIn: '7d' });
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'workspace';
}

export async function createStrictOrganization(name: string): Promise<IOrganization> {
  const trimmed = name.trim();
  const nameLower = trimmed.toLowerCase();
  const slug = slugify(trimmed);

  const existing = await Organization.findOne({
    $or: [{ nameLower }, { slug }],
  })
    .select('_id')
    .lean();

  if (existing) {
    throw new AppError(409, 'Organization name is already taken');
  }

  return Organization.create({ name: trimmed, nameLower, slug, plan: 'free' });
}
