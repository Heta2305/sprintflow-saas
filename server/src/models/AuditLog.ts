import { Schema, model, type Document, type Types } from 'mongoose';

export interface IAuditLog extends Document {
  tenantId: Types.ObjectId;
  actorId?: Types.ObjectId;
  action: string;
  target: string;
  timestamp: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    action: { type: String, required: true, trim: true },
    target: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

auditLogSchema.index({ tenantId: 1, timestamp: -1 });

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
