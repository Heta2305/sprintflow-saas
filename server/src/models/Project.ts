import { Schema, model, type Document, type Types } from 'mongoose';

export interface IProject extends Document {
  tenantId: Types.ObjectId;
  name: string;
  nameLower: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const projectSchema = new Schema<IProject>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

projectSchema.pre('validate', function (next) {
  if (this.name) {
    this.nameLower = this.name.trim().toLowerCase();
  }
  next();
});

projectSchema.index({ tenantId: 1, nameLower: 1 }, { unique: true });

export const Project = model<IProject>('Project', projectSchema);
