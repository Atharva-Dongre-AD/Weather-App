import type { NextFunction, Request, Response } from 'express';
import {
  deviceLocationUpdateSchema,
  preferencesUpdateSchema,
  pushSubscriptionSchema,
  pushUnsubscribeSchema
} from '@atmos/shared';
import { getPublicVapidKey, isVapidConfigured } from '../config/vapid.js';
import { DeviceModel } from '../models/Device.js';
import { NotificationHistoryModel } from '../models/NotificationHistory.js';
import { PreferenceModel } from '../models/Preference.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import { processDeviceEnvironmentalEvaluation } from '../services/alertPipelineService.js';
import { registerNewDevice } from '../services/deviceAuthService.js';
import { environmentalService } from '../services/environmentalService.js';
import {
  createAndDeliverTestNotification,
  serializeNotification
} from '../services/pushService.js';
import type { AuthenticatedRequest } from '../middleware/deviceAuth.js';

export async function registerDevice(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const creds = await registerNewDevice();
    res.status(201).json(creds);
  } catch (err) {
    next(err);
  }
}

export async function updateDeviceLocation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = req.device!;
    const body = deviceLocationUpdateSchema.parse(req.body);
    const prefs =
      (await PreferenceModel.findOne({ deviceId: device.deviceId })) ??
      (await PreferenceModel.create({ deviceId: device.deviceId }));

    const resolvedName =
      body.locationName ??
      (await environmentalService.reverseGeocode(body.lat, body.lon)).name;

    device.lastKnownLocation = {
      lat: body.lat,
      lon: body.lon,
      accuracy: body.accuracy,
      locationName: resolvedName,
      source: body.source,
      updatedAt: new Date()
    };

    if (typeof body.monitoringConsent === 'boolean') {
      device.monitoringConsent = body.monitoringConsent;
      device.monitoringStatus =
        body.monitoringConsent && prefs.backgroundMonitoring.mode !== 'disabled'
          ? 'active'
          : 'paused';
    }

    await device.save();

    // Evaluate environmental conditions for this updated location
    let generatedAlerts: Awaited<ReturnType<typeof processDeviceEnvironmentalEvaluation>> = [];
    try {
      const snapshot = await environmentalService.getEnvironmentalSnapshot({
        lat: body.lat,
        lon: body.lon,
        aqiStandard: prefs.aqiStandard
      });
      generatedAlerts = await processDeviceEnvironmentalEvaluation(
        device,
        snapshot,
        'location_change',
        device.monitoringConsent
      );
    } catch {
      // Do not fail location save if upstream weather provider transiently fails
    }

    res.json({
      location: {
        lat: device.lastKnownLocation.lat,
        lon: device.lastKnownLocation.lon,
        accuracy: device.lastKnownLocation.accuracy,
        locationName: device.lastKnownLocation.locationName,
        source: device.lastKnownLocation.source,
        updatedAt: device.lastKnownLocation.updatedAt.toISOString()
      },
      monitoringConsent: device.monitoringConsent,
      monitoringStatus: device.monitoringStatus,
      generatedAlerts
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteDeviceData(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    await Promise.all([
      DeviceModel.deleteOne({ deviceId }),
      PreferenceModel.deleteOne({ deviceId }),
      PushSubscriptionModel.deleteMany({ deviceId }),
      NotificationHistoryModel.deleteMany({ deviceId })
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function getPreferences(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    let prefs = await PreferenceModel.findOne({ deviceId });
    if (!prefs) {
      prefs = await PreferenceModel.create({ deviceId });
    }
    const pushCount = await PushSubscriptionModel.countDocuments({
      deviceId,
      status: 'active'
    });

    res.json({
      preferences: {
        temperatureUnit: prefs.temperatureUnit,
        windSpeedUnit: prefs.windSpeedUnit,
        aqiStandard: prefs.aqiStandard,
        rainProbabilityThreshold: prefs.rainProbabilityThreshold,
        aqiAlertThreshold: prefs.aqiAlertThreshold,
        enabledCategories: prefs.enabledCategories,
        cooldownMinutes: prefs.cooldownMinutes,
        quietHours: prefs.quietHours,
        backgroundMonitoring: prefs.backgroundMonitoring,
        savedLocations: prefs.savedLocations,
        theme: prefs.theme,
        reducedMotion: prefs.reducedMotion
      },
      deviceStatus: {
        monitoringConsent: req.device!.monitoringConsent,
        monitoringStatus: req.device!.monitoringStatus,
        activePushSubscriptions: pushCount,
        lastKnownLocation: req.device!.lastKnownLocation
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = req.device!;
    const body = preferencesUpdateSchema.parse(req.body);

    const prefs = await PreferenceModel.findOneAndUpdate(
      { deviceId: device.deviceId },
      { $set: body },
      { new: true, upsert: true }
    );

    if (body.backgroundMonitoring?.mode === 'disabled') {
      device.monitoringStatus = 'paused';
      await device.save();
    } else if (body.backgroundMonitoring && device.monitoringConsent) {
      device.monitoringStatus = 'active';
      await device.save();
    }

    res.json({
      preferences: {
        temperatureUnit: prefs.temperatureUnit,
        windSpeedUnit: prefs.windSpeedUnit,
        aqiStandard: prefs.aqiStandard,
        rainProbabilityThreshold: prefs.rainProbabilityThreshold,
        aqiAlertThreshold: prefs.aqiAlertThreshold,
        enabledCategories: prefs.enabledCategories,
        cooldownMinutes: prefs.cooldownMinutes,
        quietHours: prefs.quietHours,
        backgroundMonitoring: prefs.backgroundMonitoring,
        savedLocations: prefs.savedLocations,
        theme: prefs.theme,
        reducedMotion: prefs.reducedMotion
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function getVapidKey(_req: Request, res: Response): Promise<void> {
  res.json({
    vapidPublicKey: getPublicVapidKey(),
    configured: isVapidConfigured()
  });
}

export async function subscribePush(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = req.device!;
    const body = pushSubscriptionSchema.parse(req.body);

    await PushSubscriptionModel.findOneAndUpdate(
      { endpoint: body.endpoint },
      {
        $set: {
          deviceId: device.deviceId,
          endpoint: body.endpoint,
          keys: body.keys,
          expirationTime: body.expirationTime ?? null,
          status: 'active',
          userAgent: body.userAgent,
          failureCount: 0
        }
      },
      { upsert: true, new: true }
    );

    device.monitoringConsent = true;
    device.monitoringStatus = 'active';
    await device.save();

    res.status(201).json({
      subscribed: true,
      monitoringStatus: device.monitoringStatus
    });
  } catch (err) {
    next(err);
  }
}

export async function unsubscribePush(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = req.device!;
    const body = pushUnsubscribeSchema.parse(req.body ?? {});

    if (body.endpoint) {
      await PushSubscriptionModel.deleteOne({
        deviceId: device.deviceId,
        endpoint: body.endpoint
      });
    } else {
      await PushSubscriptionModel.deleteMany({ deviceId: device.deviceId });
    }

    const remaining = await PushSubscriptionModel.countDocuments({
      deviceId: device.deviceId,
      status: 'active'
    });
    if (remaining === 0) {
      device.monitoringStatus = 'paused';
      await device.save();
    }

    res.json({ unsubscribed: true, activeSubscriptions: remaining });
  } catch (err) {
    next(err);
  }
}

export async function sendTestPush(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = req.device!;
    const locName = device.lastKnownLocation?.locationName ?? 'Current Location';
    const result = await createAndDeliverTestNotification(device.deviceId, locName);

    res.json({
      notification: result.notification,
      pushDelivery: result.pushResult
    });
  } catch (err) {
    next(err);
  }
}

export async function getNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    const docs = await NotificationHistoryModel.find({ deviceId })
      .sort({ createdAt: -1 })
      .limit(100);

    const unreadCount = docs.filter((d) => !d.read).length;

    res.json({
      notifications: docs.map(serializeNotification),
      unreadCount
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    const updated = await NotificationHistoryModel.findOneAndUpdate(
      { _id: req.params.id, deviceId },
      { $set: { read: true } },
      { new: true }
    );

    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Notification not found.' });
      return;
    }

    res.json({ notification: serializeNotification(updated) });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    await NotificationHistoryModel.updateMany(
      { deviceId, read: false },
      { $set: { read: true } }
    );
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteNotification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    const result = await NotificationHistoryModel.deleteOne({
      _id: req.params.id,
      deviceId
    });
    if (result.deletedCount === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Notification not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function clearNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = req.device!.deviceId;
    await NotificationHistoryModel.deleteMany({ deviceId });
    res.json({ cleared: true });
  } catch (err) {
    next(err);
  }
}
