import type { NotificationRecord } from '@atmos/shared';
import { isVapidConfigured, webpush } from '../config/vapid.js';
import { logger } from '../config/logger.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import { NotificationHistoryModel } from '../models/NotificationHistory.js';

const APPROVED_DEEP_LINKS = new Set([
  '/',
  '/dashboard',
  '/forecast',
  '/air-quality',
  '/explore',
  '/alerts',
  '/settings'
]);

export function sanitizeDeepLink(link?: string): string {
  if (!link || !APPROVED_DEEP_LINKS.has(link)) {
    return '/alerts';
  }
  return link;
}

export interface WebPushPayload {
  id: string;
  title: string;
  body: string;
  tag: string;
  severity: string;
  locationName: string;
  deepLink: string;
  timestamp: string;
  icon: string;
  badge: string;
  actions?: Array<{ action: string; title: string }>;
}

export async function deliverPushToDevice(
  deviceId: string,
  notification: {
    id: string;
    title: string;
    message: string;
    category: string;
    severity: string;
    locationName: string;
    deepLink: string;
    dedupeKey: string;
    createdAt: Date | string;
  }
): Promise<{ deliveredCount: number; failedCount: number; configured: boolean }> {
  if (!isVapidConfigured()) {
    return { deliveredCount: 0, failedCount: 0, configured: false };
  }

  const subscriptions = await PushSubscriptionModel.find({
    deviceId,
    status: 'active'
  });

  if (subscriptions.length === 0) {
    return { deliveredCount: 0, failedCount: 0, configured: true };
  }

  const safeLink = sanitizeDeepLink(notification.deepLink);
  const payload: WebPushPayload = {
    id: notification.id,
    title: notification.title,
    body: notification.message,
    tag: notification.dedupeKey,
    severity: notification.severity,
    locationName: notification.locationName,
    deepLink: safeLink,
    timestamp:
      notification.createdAt instanceof Date
        ? notification.createdAt.toISOString()
        : notification.createdAt,
    icon: '/icons/atmos-192.png',
    badge: '/icons/atmos-badge-72.png',
    actions: [
      { action: 'view_details', title: 'View Details' },
      { action: 'manage_alerts', title: 'Manage Alerts' }
    ]
  };

  let deliveredCount = 0;
  let failedCount = 0;

  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.keys.p256dh,
            auth: sub.keys.auth
          }
        },
        JSON.stringify(payload),
        { TTL: 60 * 60 }
      );

      sub.lastDeliveryAttemptAt = new Date();
      sub.lastDeliveryStatus = 'success';
      sub.failureCount = 0;
      await sub.save();
      deliveredCount++;
    } catch (err: unknown) {
      failedCount++;
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 500;

      sub.lastDeliveryAttemptAt = new Date();
      sub.lastDeliveryStatus = 'failed';
      sub.failureCount += 1;

      // 404 / 410 means push subscription expired or revoked — remove/invalidate cleanly
      if (statusCode === 404 || statusCode === 410) {
        sub.status = 'expired';
        await sub.save();
        logger.info({ endpoint: sub.endpoint.slice(0, 48) }, 'Marked expired push subscription');
      } else if (statusCode === 400 || statusCode === 401 || statusCode === 403) {
        sub.status = 'invalid';
        await sub.save();
        logger.warn({ statusCode }, 'Marked invalid push subscription');
      } else {
        await sub.save();
        logger.warn({ statusCode }, 'Transient push delivery failure');
      }
    }
  }

  return { deliveredCount, failedCount, configured: true };
}

export function serializeNotification(doc: {
  _id: unknown;
  category: NotificationRecord['category'];
  severity: NotificationRecord['severity'];
  title: string;
  message: string;
  sourceLabel: NotificationRecord['sourceLabel'];
  deepLink: string;
  locationName: string;
  coordinates?: { lat?: number | null; lon?: number | null } | null;
  environmentalSnapshot?: NotificationRecord['environmentalSnapshot'];
  dedupeKey: string;
  read: boolean;
  deliveryStatus: NotificationRecord['deliveryStatus'];
  createdAt: Date;
}): NotificationRecord {
  const hasCoords =
    doc.coordinates &&
    typeof doc.coordinates.lat === 'number' &&
    typeof doc.coordinates.lon === 'number';

  return {
    id: String(doc._id),
    category: doc.category,
    severity: doc.severity,
    title: doc.title,
    message: doc.message,
    sourceLabel: doc.sourceLabel,
    deepLink: sanitizeDeepLink(doc.deepLink),
    locationName: doc.locationName,
    coordinates: hasCoords
      ? { lat: doc.coordinates!.lat as number, lon: doc.coordinates!.lon as number }
      : undefined,
    environmentalSnapshot: doc.environmentalSnapshot,
    dedupeKey: doc.dedupeKey,
    read: doc.read,
    deliveryStatus: doc.deliveryStatus,
    createdAt: doc.createdAt.toISOString()
  };
}

export async function createAndDeliverTestNotification(
  deviceId: string,
  locationName = 'Current Device'
): Promise<{
  notification: NotificationRecord;
  pushResult: { deliveredCount: number; failedCount: number; configured: boolean };
}> {
  const doc = await NotificationHistoryModel.create({
    deviceId,
    category: 'system_test',
    severity: 'info',
    title: 'ATMOS Smart Alerts Active',
    message: `Native system notifications are verified for ${locationName}. You will be alerted when air quality or rain thresholds change.`,
    sourceLabel: 'System Test',
    deepLink: '/alerts',
    locationName,
    dedupeKey: `test:${Date.now()}`,
    read: false,
    deliveryStatus: 'pending'
  });

  const pushResult = await deliverPushToDevice(deviceId, {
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
    pushResult.deliveredCount > 0
      ? 'sent'
      : pushResult.failedCount > 0
        ? 'failed'
        : 'in_app_only';
  await doc.save();

  return {
    notification: serializeNotification(doc),
    pushResult
  };
}
