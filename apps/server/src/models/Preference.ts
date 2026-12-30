import mongoose, { Schema, type Document } from 'mongoose';
import type { DevicePreferences } from '@atmos/shared';

export interface IPreference extends Document, DevicePreferences {
  deviceId: string;
  createdAt: Date;
  updatedAt: Date;
}

const savedLocationSubSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, enum: ['Home', 'Work', 'College', 'Custom'], required: true },
    name: { type: String, required: true },
    lat: { type: Number, required: true },
    lon: { type: Number, required: true },
    country: { type: String },
    region: { type: String },
    createdAt: { type: String, required: true }
  },
  { _id: false }
);

const preferenceSchema = new Schema<IPreference>(
  {
    deviceId: { type: String, required: true, unique: true, index: true },
    temperatureUnit: { type: String, enum: ['celsius', 'fahrenheit'], default: 'celsius' },
    windSpeedUnit: { type: String, enum: ['kmh', 'ms', 'mph'], default: 'kmh' },
    aqiStandard: { type: String, enum: ['CPCB_IN', 'US_EPA', 'OWM_INDEX_1_5'], default: 'CPCB_IN' },
    rainProbabilityThreshold: { type: Number, default: 60 },
    aqiAlertThreshold: { type: Number, default: 150 },
    enabledCategories: {
      aqi: { type: Boolean, default: true },
      rain: { type: Boolean, default: true },
      severeWeather: { type: Boolean, default: true },
      uvAndHeat: { type: Boolean, default: true },
      locationChange: { type: Boolean, default: true }
    },
    cooldownMinutes: { type: Number, default: 90 },
    quietHours: {
      enabled: { type: Boolean, default: false },
      startHour: { type: Number, default: 23 },
      endHour: { type: Number, default: 7 }
    },
    backgroundMonitoring: {
      mode: {
        type: String,
        enum: ['last_known', 'home', 'work', 'disabled'],
        default: 'last_known'
      },
      expiryHours: { type: Number, default: 24 }
    },
    savedLocations: { type: [savedLocationSubSchema], default: [] },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    reducedMotion: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const PreferenceModel = mongoose.model<IPreference>('Preference', preferenceSchema);
