import { Schema, model, type Document } from 'mongoose';

export type PlanTier = 'free' | 'pro';

export interface IOrganization extends Document {
  name: string;
  nameLower: string;
  slug: string;
  plan: PlanTier;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true, unique: true, lowercase: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    plan: { type: String, enum: ['free', 'pro'], default: 'free' },
  },
  { timestamps: true }
);

organizationSchema.pre('validate', function (next) {
  if (this.name) {
    this.nameLower = this.name.trim().toLowerCase();
  }
  next();
});

export const Organization = model<IOrganization>('Organization', organizationSchema);
