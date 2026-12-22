import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

interface TokenPayload {
  userId: string;
  activeTenantId: string;
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.token as string | undefined;
  if (!token) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    if (!Types.ObjectId.isValid(decoded.userId) || !Types.ObjectId.isValid(decoded.activeTenantId)) {
      res.status(401).json({ message: 'Invalid token payload' });
      return;
    }

    const user = await User.findById(decoded.userId).select('isEmailVerified').lean();
    if (!user) {
      res.status(401).json({ message: 'User account not found' });
      return;
    }

    if (!user.isEmailVerified) {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Email verification is required',
      });
      return;
    }

    req.user = {
      userId: new Types.ObjectId(decoded.userId),
      activeTenantId: new Types.ObjectId(decoded.activeTenantId),
    };
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}
