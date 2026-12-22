import { Schema, model, type Document, type Types } from 'mongoose';

export type InviteRole = 'admin' | 'member' | 'viewer';

export interface IInvite extends Document {
  tenantId: Types.ObjectId;
  email: string;
  role: InviteRole;
  token: string;
  expiresAt: Date;
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inviteSchema = new Schema<IInvite>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['admin', 'member', 'viewer'], required: true },
    token: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, required: false },
  },
  { timestamps: true }
);

export const Invite = model<IInvite>('Invite', inviteSchema);
