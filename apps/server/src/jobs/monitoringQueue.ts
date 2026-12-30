import { Queue } from 'bullmq';
import { clusterCoordinatesKey, type AqiStandard } from '@atmos/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { DeviceModel, type IDevice } from '../models/Device.js';
import { PreferenceModel } from '../models/Preference.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import { processDeviceEnvironmentalEvaluation } from '../services/alertPipelineService.js';
import { environmentalService } from '../services/environmentalService.js';

export const MONITORING_QUEUE_NAME = 'atmos-environmental-monitoring';

export function createMonitoringQueue(): Queue {
  return new Queue(MONITORING_QUEUE_NAME, {
    connection: { url: env.REDIS_URL },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 50,
      removeOnFail: 100
    }
  });
}

export async function scheduleRecurringMonitoring(queue: Queue): Promise<void> {
  await queue.upsertJobScheduler(
    'atmos-periodic-sweep',
    { every: env.WORKER_POLL_INTERVAL_MS },
    {
      name: 'evaluate-monitored-devices',
      data: { scheduledAt: new Date().toISOString() }
    }
  );
  logger.info(
    { intervalMs: env.WORKER_POLL_INTERVAL_MS },
    'Scheduled recurring environmental monitoring sweep'
  );
}

interface TargetDeviceEntry {
  device: IDevice;
  lat: number;
  lon: number;
  locationName: string;
  aqiStandard: AqiStandard;
}

/**
 * Executes one full closed-app background monitoring sweep across all consented devices.
 * Strictly uses explicitly saved Home/Work locations or unexpired last-known locations.
 */
export async function runMonitoringCycle(): Promise<{
  evaluatedDevices: number;
  expiredDevices: number;
  alertsGenerated: number;
}> {
  const activeDevices = await DeviceModel.find({
    monitoringConsent: true,
    monitoringStatus: 'active'
  });

  if (activeDevices.length === 0) {
    return { evaluatedDevices: 0, expiredDevices: 0, alertsGenerated: 0 };
  }

  const deviceIds = activeDevices.map((d) => d.deviceId);
  const [prefsList, subsList] = await Promise.all([
    PreferenceModel.find({ deviceId: { $in: deviceIds } }),
    PushSubscriptionModel.find({ deviceId: { $in: deviceIds }, status: 'active' })
  ]);

  const prefsMap = new Map(prefsList.map((p) => [p.deviceId, p]));
  const activeSubSet = new Set(subsList.map((s) => s.deviceId));

  const clusters = new Map<string, TargetDeviceEntry[]>();
  let expiredDevices = 0;

  for (const device of activeDevices) {
    // Only monitor devices that actually have an active push subscription
    if (!activeSubSet.has(device.deviceId)) continue;

    const prefs = prefsMap.get(device.deviceId);
    const mode = prefs?.backgroundMonitoring.mode ?? 'last_known';
    const expiryHours = prefs?.backgroundMonitoring.expiryHours ?? 24;
    const standard: AqiStandard = prefs?.aqiStandard ?? 'CPCB_IN';

    if (mode === 'disabled') continue;

    let targetLat: number | undefined;
    let targetLon: number | undefined;
    let targetName = 'Monitored Location';

    if (mode === 'home') {
      const home = prefs?.savedLocations.find((l) => l.label === 'Home');
      if (home) {
        targetLat = home.lat;
        targetLon = home.lon;
        targetName = home.name;
      }
    } else if (mode === 'work') {
      const work = prefs?.savedLocations.find(
        (l) => l.label === 'Work' || l.label === 'College'
      );
      if (work) {
        targetLat = work.lat;
        targetLon = work.lon;
        targetName = work.name;
      }
    } else if (device.lastKnownLocation?.updatedAt) {
      const ageMs = Date.now() - new Date(device.lastKnownLocation.updatedAt).getTime();
      const maxAgeMs = expiryHours * 3600_000;
      if (ageMs > maxAgeMs) {
        device.monitoringStatus = 'expired';
        await device.save();
        expiredDevices++;
        continue;
      }
      targetLat = device.lastKnownLocation.lat;
      targetLon = device.lastKnownLocation.lon;
      targetName = device.lastKnownLocation.locationName ?? 'Last Known Location';
    }

    if (typeof targetLat !== 'number' || typeof targetLon !== 'number') {
      continue;
    }

    const clusterKey = `${standard}:${clusterCoordinatesKey(
      targetLat,
      targetLon,
      env.LOCATION_CLUSTER_PRECISION
    )}`;
    const group = clusters.get(clusterKey) ?? [];
    group.push({
      device,
      lat: targetLat,
      lon: targetLon,
      locationName: targetName,
      aqiStandard: standard
    });
    clusters.set(clusterKey, group);
  }

  let evaluatedDevices = 0;
  let alertsGenerated = 0;

  for (const [, entries] of clusters) {
    const rep = entries[0];
    try {
      const snapshot = await environmentalService.getEnvironmentalSnapshot({
        lat: rep.lat,
        lon: rep.lon,
        aqiStandard: rep.aqiStandard
      });

      for (const entry of entries) {
        const localizedSnapshot = {
          ...snapshot,
          location: {
            ...snapshot.location,
            name: entry.locationName || snapshot.location.name
          }
        };
        const alerts = await processDeviceEnvironmentalEvaluation(
          entry.device,
          localizedSnapshot,
          'scheduled_poll',
          true
        );
        evaluatedDevices++;
        alertsGenerated += alerts.length;
      }
    } catch (err) {
      logger.warn({ err }, 'Failed environmental fetch for monitoring cluster');
    }
  }

  return { evaluatedDevices, expiredDevices, alertsGenerated };
}
