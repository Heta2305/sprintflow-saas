import { Schema, model, type Document, type Types } from 'mongoose';

export type PaymentStatus = 'created' | 'paid' | 'failed';

export interface IPayment extends Document {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  sessionId: string;
  dodoPaymentId?: string;
  webhookEventId?: string;
  amount?: number;
  currency: string;
  plan: 'pro';
  status: PaymentStatus;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sessionId: { type: String, required: true, unique: true, trim: true },
    dodoPaymentId: { type: String, unique: true, sparse: true, trim: true },
    webhookEventId: { type: String, unique: true, sparse: true, trim: true },
    amount: { type: Number },
    currency: { type: String, default: 'INR', trim: true },
    plan: { type: String, enum: ['pro'], default: 'pro', required: true },
    status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created', required: true },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

paymentSchema.index({ tenantId: 1, createdAt: -1 });

export const Payment = model<IPayment>('Payment', paymentSchema);
