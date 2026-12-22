import { Schema, model, type Document, type Types } from 'mongoose';

export type MonitorStatus = 'pending' | 'up' | 'down';

export interface IMonitor extends Document {
  tenantId: Types.ObjectId;
  name: string;
  url: string;
  status: MonitorStatus;
  lastCheckedAt?: Date;
  lastResponseMs?: number;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const monitorSchema = new Schema<IMonitor>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    url: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: isValidHttpUrl,
        message: 'URL must be a valid http or https URL',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'up', 'down'],
      default: 'pending',
    },
    lastCheckedAt: { type: Date },
    lastResponseMs: { type: Number },
    lastError: { type: String, trim: true },
  },
  { timestamps: true }
);

monitorSchema.index({ tenantId: 1, createdAt: -1 });
monitorSchema.index({ tenantId: 1, url: 1 }, { unique: true });

export const Monitor = model<IMonitor>('Monitor', monitorSchema);
