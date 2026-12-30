import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { DeviceModel, type IDevice } from '../models/Device.js';
import { PreferenceModel } from '../models/Preference.js';

export function hashDeviceToken(token: string): string {
  return crypto
    .createHmac('sha256', env.DEVICE_TOKEN_SECRET)
    .update(token)
    .digest('hex');
}

export async function registerNewDevice(): Promise<{
  deviceId: string;
  deviceToken: string;
}> {
  const deviceId = crypto.randomUUID();
  const deviceToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashDeviceToken(deviceToken);

  await DeviceModel.create({
    deviceId,
    tokenHash,
    monitoringConsent: false,
    monitoringStatus: 'paused'
  });

  await PreferenceModel.create({ deviceId });

  return { deviceId, deviceToken };
}

export async function verifyDeviceCredentials(
  deviceId: string,
  deviceToken: string
): Promise<IDevice | null> {
  if (!deviceId || !deviceToken) return null;
  const device = await DeviceModel.findOne({ deviceId });
  if (!device) return null;

  const expectedHash = Buffer.from(device.tokenHash, 'hex');
  const actualHash = Buffer.from(hashDeviceToken(deviceToken), 'hex');

  if (expectedHash.length !== actualHash.length) return null;
  if (!crypto.timingSafeEqual(expectedHash, actualHash)) return null;

  return device;
}
