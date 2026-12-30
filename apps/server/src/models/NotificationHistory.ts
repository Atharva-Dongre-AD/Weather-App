import mongoose, { Schema, type Document } from 'mongoose';
import type { AqiStandard, NotificationCategory, NotificationSeverity } from '@atmos/shared';

export interface INotificationHistory extends Document {
  deviceId: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  sourceLabel: 'ATMOS Environmental Advisory' | 'Provider Warning' | 'System Test';
  deepLink: string;
  locationName: string;
  coordinates?: { lat: number; lon: number };
  environmentalSnapshot?: {
    aqiValue?: number | null;
    aqiStandard?: AqiStandard;
    aqiCategory?: string;
    temperatureC?: number;
    precipitationProbability?: number;
    observedAt?: string;
  };
  dedupeKey: string;
  read: boolean;
  deliveryStatus: 'in_app_only' | 'pending' | 'sent' | 'failed';
  createdAt: Date;
}

const notificationHistorySchema = new Schema<INotificationHistory>(
  {
    deviceId: { type: String, required: true, index: true },
    category: { type: String, required: true },
    severity: { type: String, enum: ['info', 'advisory', 'warning', 'critical'], required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    sourceLabel: {
      type: String,
      enum: ['ATMOS Environmental Advisory', 'Provider Warning', 'System Test'],
      default: 'ATMOS Environmental Advisory'
    },
    deepLink: { type: String, required: true, default: '/alerts' },
    locationName: { type: String, required: true },
    coordinates: {
      lat: { type: Number },
      lon: { type: Number }
    },
    environmentalSnapshot: {
      aqiValue: { type: Number },
      aqiStandard: { type: String },
      aqiCategory: { type: String },
      temperatureC: { type: Number },
      precipitationProbability: { type: Number },
      observedAt: { type: String }
    },
    dedupeKey: { type: String, required: true, index: true },
    read: { type: Boolean, default: false },
    deliveryStatus: {
      type: String,
      enum: ['in_app_only', 'pending', 'sent', 'failed'],
      default: 'in_app_only'
    },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 } // 30-day retention
  },
  { timestamps: false }
);

notificationHistorySchema.index({ deviceId: 1, dedupeKey: 1, createdAt: -1 });

export const NotificationHistoryModel = mongoose.model<INotificationHistory>(
  'NotificationHistory',
  notificationHistorySchema
);
