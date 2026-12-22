import { Schema, model, type Document, type Types } from 'mongoose';
import type { MembershipRole } from '../types/express.js';

export interface IMembership {
  tenantId: Types.ObjectId;
  role: MembershipRole;
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  isEmailVerified: boolean;
  emailOtpHash?: string;
  emailOtpExpiresAt?: Date;
  emailOtpAttempts: number;
  emailOtpLastSentAt?: Date;
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  memberships: IMembership[];
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    role: { type: String, enum: ['owner', 'admin', 'member', 'viewer'], required: true },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    isEmailVerified: { type: Boolean, default: false },
    emailOtpHash: { type: String },
    emailOtpExpiresAt: { type: Date },
    emailOtpAttempts: { type: Number, default: 0 },
    emailOtpLastSentAt: { type: Date },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    memberships: { type: [membershipSchema], default: [] },
  },
  { timestamps: true }
);

userSchema.index({ 'memberships.tenantId': 1 });

export const User = model<IUser>('User', userSchema);
