import {
  evaluateEnvironmentalAlerts,
  getAqiCategory,
  type EnvironmentalSnapshot,
  type NotificationRecord
} from '@atmos/shared';
import { DeviceModel, type IDevice } from '../models/Device.js';
import { NotificationHistoryModel } from '../models/NotificationHistory.js';
import { PreferenceModel } from '../models/Preference.js';
import {
  deliverPushToDevice,
  sanitizeDeepLink,
  serializeNotification
} from './pushService.js';

function isWithinQuietHours(
  quietHours: { enabled: boolean; startHour: number; endHour: number },
  now = new Date()
): boolean {
  if (!quietHours.enabled) return false;
  const hour = now.getHours();
  if (quietHours.startHour <= quietHours.endHour) {
    return hour >= quietHours.startHour && hour < quietHours.endHour;
  }
  return hour >= quietHours.startHour || hour < quietHours.endHour;
}

export async function processDeviceEnvironmentalEvaluation(
  device: IDevice,
  snapshot: EnvironmentalSnapshot,
  triggerReason: 'location_change' | 'scheduled_poll' = 'scheduled_poll',
  deliverPush = true
): Promise<NotificationRecord[]> {
  const prefs =
    (await PreferenceModel.findOne({ deviceId: device.deviceId })) ??
    (await PreferenceModel.create({ deviceId: device.deviceId }));

  const candidates = evaluateEnvironmentalAlerts(
    snapshot,
    {
      aqiStandard: prefs.aqiStandard,
      aqiAlertThreshold: prefs.aqiAlertThreshold,
      rainProbabilityThreshold: prefs.rainProbabilityThreshold,
      enabledCategories: prefs.enabledCategories
    },
    device.lastAlertState
      ? {
          lastAqiValue: device.lastAlertState.lastAqiValue,
          lastAqiStandard: device.lastAlertState.lastAqiStandard,
          lastAqiCategoryRank: device.lastAlertState.lastAqiCategoryRank,
          lastConditionGroup: device.lastAlertState.lastConditionGroup,
          lastLocationName: device.lastAlertState.lastLocationName
        }
      : undefined,
    triggerReason
  );

  const createdNotifications: NotificationRecord[] = [];
  const cooldownCutoff = new Date(Date.now() - prefs.cooldownMinutes * 60_000);
  const quiet = isWithinQuietHours(prefs.quietHours);

  for (const candidate of candidates) {
    // Check deduplication within cooldown window
    const recentDuplicate = await NotificationHistoryModel.findOne({
      deviceId: device.deviceId,
      dedupeKey: candidate.dedupeKey,
      createdAt: { $gte: cooldownCutoff }
    });

    if (recentDuplicate) {
      continue;
    }

    const doc = await NotificationHistoryModel.create({
      deviceId: device.deviceId,
      category: candidate.category,
      severity: candidate.severity,
      title: candidate.title,
      message: candidate.message,
      sourceLabel: candidate.sourceLabel,
      deepLink: sanitizeDeepLink(candidate.deepLink),
      locationName: snapshot.location.name,
      coordinates: { lat: snapshot.location.lat, lon: snapshot.location.lon },
      environmentalSnapshot: candidate.environmentalSnapshot,
      dedupeKey: candidate.dedupeKey,
      read: false,
      deliveryStatus: deliverPush && (!quiet || candidate.severity === 'critical') ? 'pending' : 'in_app_only'
    });

    if (deliverPush && (!quiet || candidate.severity === 'critical')) {
      const result = await deliverPushToDevice(device.deviceId, {
        id: String(doc._id),
        title: doc.title,
        message: doc.message,
        category: doc.category,
        severity: doc.severity,
        locationName: doc.locationName,
        deepLink: doc.deepLink,
        dedupeKey: doc.dedupeKey,
        createdAt: doc.createdAt
      });

      doc.deliveryStatus =
        result.deliveredCount > 0
          ? 'sent'
          : result.failedCount > 0
            ? 'failed'
            : 'in_app_only';
      await doc.save();
    }

    createdNotifications.push(serializeNotification(doc));
  }

  // Update lastAlertState
  const aqiCat = getAqiCategory(snapshot.airQuality.standard, snapshot.airQuality.aqiValue);
  await DeviceModel.updateOne(
    { deviceId: device.deviceId },
    {
      $set: {
        lastAlertState: {
          lastAqiValue: snapshot.airQuality.aqiValue,
          lastAqiStandard: snapshot.airQuality.standard,
          lastAqiCategoryRank: aqiCat.rank,
          lastConditionGroup: snapshot.weather.conditionGroup,
          lastLocationName: snapshot.location.name,
          lastEvaluatedAt: new Date()
        }
      }
    }
  );

  return createdNotifications;
}
