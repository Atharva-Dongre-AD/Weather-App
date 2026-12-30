import mongoose, { Schema, type Document } from 'mongoose';

export interface IPushSubscription extends Document {
  deviceId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  expirationTime?: number | null;
  status: 'active' | 'invalid' | 'expired';
  userAgent?: string;
  lastDeliveryAttemptAt?: Date;
  lastDeliveryStatus?: 'success' | 'failed';
  failureCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const pushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    deviceId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true }
    },
    expirationTime: { type: Number, default: null },
    status: {
      type: String,
      enum: ['active', 'invalid', 'expired'],
      default: 'active',
      index: true
    },
    userAgent: { type: String },
    lastDeliveryAttemptAt: { type: Date },
    lastDeliveryStatus: { type: String, enum: ['success', 'failed'] },
    failureCount: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export const PushSubscriptionModel = mongoose.model<IPushSubscription>(
  'PushSubscription',
  pushSubscriptionSchema
);
