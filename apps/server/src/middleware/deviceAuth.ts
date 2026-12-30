import type { NextFunction, Request, Response } from 'express';
import { verifyDeviceCredentials } from '../services/deviceAuthService.js';
import type { IDevice } from '../models/Device.js';

export interface AuthenticatedRequest extends Request {
  device?: IDevice;
}

export async function requireDeviceAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const deviceId = req.header('x-device-id') ?? '';
  const deviceToken = req.header('x-device-token') ?? '';

  if (!deviceId || !deviceToken) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Device authentication headers (x-device-id, x-device-token) are required.'
    });
    return;
  }

  try {
    const device = await verifyDeviceCredentials(deviceId, deviceToken);
    if (!device) {
      res.status(401).json({
        error: 'INVALID_DEVICE_CREDENTIALS',
        message: 'Device credentials are invalid or have been deleted.'
      });
      return;
    }

    req.device = device;
    next();
  } catch (err) {
    next(err);
  }
}
