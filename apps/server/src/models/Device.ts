import mongoose, { Schema, type Document } from 'mongoose';

export interface IDevice extends Document {
  deviceId: string;
  tokenHash: string;
  lastKnownLocation?: {
    lat: number;
    lon: number;
    accuracy?: number;
    locationName?: string;
    source: 'gps_active' | 'manual';
    updatedAt: Date;
  };
  monitoringConsent: boolean;
  monitoringStatus: 'active' | 'paused' | 'expired';
  lastAlertState?: {
    lastAqiValue?: number | null;
    lastAqiStandard?: string;
    lastAqiCategoryRank?: number;
    lastConditionGroup?: string;
    lastLocationName?: string;
    lastEvaluatedAt?: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const deviceSchema = new Schema<IDevice>(
  {
    deviceId: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true },
    lastKnownLocation: {
      lat: { type: Number },
      lon: { type: Number },
      accuracy: { type: Number },
      locationName: { type: String },
      source: { type: String, enum: ['gps_active', 'manual'] },
      updatedAt: { type: Date }
    },
    monitoringConsent: { type: Boolean, default: false },
    monitoringStatus: {
      type: String,
      enum: ['active', 'paused', 'expired'],
      default: 'paused'
    },
    lastAlertState: {
      lastAqiValue: { type: Number },
      lastAqiStandard: { type: String },
      lastAqiCategoryRank: { type: Number },
      lastConditionGroup: { type: String },
      lastLocationName: { type: String },
      lastEvaluatedAt: { type: Date }
    }
  },
  { timestamps: true }
);

export const DeviceModel = mongoose.model<IDevice>('Device', deviceSchema);
