/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Cache GET environmental responses for offline fallback
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.pathname.startsWith('/api/v1/') &&
    !url.pathname.includes('/notifications') &&
    !url.pathname.includes('/preferences'),
  new NetworkFirst({
    cacheName: 'atmos-environmental-api-v1',
    networkTimeoutSeconds: 4,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60 * 24 // 24 hours max cached fallback
      })
    ]
  })
);

// Cache static map / font assets
registerRoute(
  ({ request }) =>
    request.destination === 'font' || request.destination === 'image',
  new StaleWhileRevalidate({
    cacheName: 'atmos-static-media-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 60 * 60 * 24 * 7
      })
    ]
  })
);

interface PushDataPayload {
  id?: string;
  title?: string;
  body?: string;
  tag?: string;
  severity?: string;
  locationName?: string;
  deepLink?: string;
  timestamp?: string;
  icon?: string;
  badge?: string;
  actions?: Array<{ action: string; title: string }>;
}

const ALLOWED_DEEP_LINKS = new Set([
  '/',
  '/dashboard',
  '/forecast',
  '/air-quality',
  '/explore',
  '/alerts',
  '/settings'
]);

function getSafeDeepLink(raw?: string): string {
  if (!raw || !ALLOWED_DEEP_LINKS.has(raw)) {
    return '/alerts';
  }
  return raw;
}

self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  let data: PushDataPayload = {};
  try {
    data = event.data.json() as PushDataPayload;
  } catch {
    data = {
      title: 'ATMOS Environmental Alert',
      body: event.data.text()
    };
  }

  const title = data.title || 'ATMOS Environmental Alert';
  const safeDeepLink = getSafeDeepLink(data.deepLink);

  const options: NotificationOptions & {
    actions?: Array<{ action: string; title: string }>;
    renotify?: boolean;
    timestamp?: number;
  } = {
    body: data.body || 'Environmental conditions updated near your monitored location.',
    icon: data.icon || '/icons/atmos-192.png',
    badge: data.badge || '/icons/atmos-badge-72.png',
    tag: data.tag || `atmos-alert-${Date.now()}`,
    renotify: true,
    requireInteraction: data.severity === 'critical',
    timestamp: data.timestamp ? Date.parse(data.timestamp) : Date.now(),
    data: {
      deepLink: safeDeepLink,
      notificationId: data.id,
      locationName: data.locationName
    },
    actions: data.actions || [
      { action: 'view_details', title: 'View Details' },
      { action: 'manage_alerts', title: 'Manage Alerts' }
    ]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const notificationData = (event.notification.data ?? {}) as { deepLink?: string };
  const targetPath =
    event.action === 'manage_alerts'
      ? '/settings'
      : getSafeDeepLink(notificationData.deepLink);

  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then((focused) => {
              if (focused && 'navigate' in focused) {
                return focused.navigate(targetUrl);
              }
              return focused;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
