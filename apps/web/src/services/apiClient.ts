import type {
  ActivitySuitabilityResult,
  AqiStandard,
  DailyBriefing,
  DevicePreferences,
  EnvironmentalSnapshot,
  NotificationRecord,
  RecommendationItem,
  ResolvedLocation
} from '@atmos/shared';
import {
  getStoredDeviceCredentials,
  setStoredDeviceCredentials,
  type DeviceCredentials
} from './offlineDb';

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let registrationInFlight: Promise<DeviceCredentials> | null = null;

export async function ensureDeviceRegistered(): Promise<DeviceCredentials> {
  const existing = await getStoredDeviceCredentials();
  if (existing) return existing;

  if (!registrationInFlight) {
    registrationInFlight = (async () => {
      const res = await fetch(`${API_BASE}/devices/register`, { method: 'POST' });
      if (!res.ok) {
        throw new ApiClientError(res.status, 'REGISTER_FAILED', 'Could not register device');
      }
      const creds = (await res.json()) as DeviceCredentials;
      await setStoredDeviceCredentials(creds);
      return creds;
    })().finally(() => {
      registrationInFlight = null;
    });
  }
  return registrationInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (rest.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (auth) {
    const creds = await ensureDeviceRegistered();
    headers.set('x-device-id', creds.deviceId);
    headers.set('x-device-token', creds.deviceToken);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers
  });

  if (res.status === 401 && auth) {
    // Re-register cleanly if token was wiped server-side
    await setStoredDeviceCredentials(null);
    const fresh = await ensureDeviceRegistered();
    headers.set('x-device-id', fresh.deviceId);
    headers.set('x-device-token', fresh.deviceToken);
    const retry = await fetch(`${API_BASE}${path}`, { ...rest, headers });
    if (!retry.ok) {
      const body = await retry.json().catch(() => ({}));
      throw new ApiClientError(
        retry.status,
        body.error || 'REQUEST_FAILED',
        body.message || `Request failed (${retry.status})`
      );
    }
    return (await retry.json()) as T;
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiClientError(
      res.status,
      body.error || 'REQUEST_FAILED',
      body.message || `Request failed (${res.status})`
    );
  }

  return (await res.json()) as T;
}

export const atmosApi = {
  async getSnapshot(
    params: { lat?: number; lon?: number; city?: string; aqiStandard?: AqiStandard },
    signal?: AbortSignal
  ): Promise<EnvironmentalSnapshot> {
    const qs = new URLSearchParams();
    if (typeof params.lat === 'number' && typeof params.lon === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lon', String(params.lon));
    }
    if (params.city) qs.set('city', params.city);
    if (params.aqiStandard) qs.set('aqiStandard', params.aqiStandard);
    return request<EnvironmentalSnapshot>(`/snapshot?${qs.toString()}`, { signal });
  },

  async searchLocations(query: string, signal?: AbortSignal): Promise<ResolvedLocation[]> {
    const qs = new URLSearchParams({ q: query, limit: '6' });
    const data = await request<{ results: ResolvedLocation[] }>(
      `/locations/search?${qs.toString()}`,
      { signal }
    );
    return data.results;
  },

  async reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<ResolvedLocation> {
    const qs = new URLSearchParams({ lat: String(lat), lon: String(lon) });
    const data = await request<{ location: ResolvedLocation }>(
      `/locations/reverse?${qs.toString()}`,
      { signal }
    );
    return data.location;
  },

  async getRecommendations(
    params: { lat?: number; lon?: number; city?: string; aqiStandard?: AqiStandard },
    signal?: AbortSignal
  ): Promise<{
    location: ResolvedLocation;
    recommendations: RecommendationItem[];
    briefing: DailyBriefing;
    activities: ActivitySuitabilityResult[];
  }> {
    const qs = new URLSearchParams();
    if (typeof params.lat === 'number' && typeof params.lon === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lon', String(params.lon));
    }
    if (params.city) qs.set('city', params.city);
    if (params.aqiStandard) qs.set('aqiStandard', params.aqiStandard);
    return request(`/recommendations?${qs.toString()}`, { signal });
  },

  async getMapGrid(
    lat: number,
    lon: number,
    aqiStandard: AqiStandard,
    signal?: AbortSignal
  ): Promise<{
    points: Array<{
      id: string;
      lat: number;
      lon: number;
      temperatureC: number;
      conditionLabel: string;
      aqiValue: number | null;
      aqiCategory: string;
      standard: AqiStandard;
      observedAt: string;
    }>;
    attribution: string;
  }> {
    const qs = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      aqiStandard
    });
    return request(`/map/grid?${qs.toString()}`, { signal });
  },

  async updateDeviceLocation(payload: {
    lat: number;
    lon: number;
    accuracy?: number;
    locationName?: string;
    monitoringConsent?: boolean;
    source?: 'gps_active' | 'manual';
  }) {
    return request<{
      location: {
        lat: number;
        lon: number;
        accuracy?: number;
        locationName?: string;
        source: string;
        updatedAt: string;
      };
      monitoringConsent: boolean;
      monitoringStatus: string;
      generatedAlerts: NotificationRecord[];
    }>('/devices/location', {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(payload)
    });
  },

  async deleteDeviceData() {
    const res = await request<{ deleted: boolean }>('/devices/me', {
      method: 'DELETE',
      auth: true
    });
    await setStoredDeviceCredentials(null);
    return res;
  },

  async getPreferences() {
    return request<{
      preferences: DevicePreferences;
      deviceStatus: {
        monitoringConsent: boolean;
        monitoringStatus: 'active' | 'paused' | 'expired';
        activePushSubscriptions: number;
        lastKnownLocation?: {
          lat: number;
          lon: number;
          locationName?: string;
          updatedAt: string;
        };
      };
    }>('/preferences', { auth: true });
  },

  async updatePreferences(patch: Partial<DevicePreferences>) {
    return request<{ preferences: DevicePreferences }>('/preferences', {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(patch)
    });
  },

  async getVapidKey() {
    return request<{ vapidPublicKey: string | null; configured: boolean }>(
      '/push/vapid-public-key'
    );
  },

  async subscribePush(subscription: PushSubscriptionJSON) {
    return request<{ subscribed: boolean; monitoringStatus: string }>('/push/subscribe', {
      method: 'POST',
      auth: true,
      body: JSON.stringify({
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        keys: subscription.keys,
        userAgent: navigator.userAgent
      })
    });
  },

  async unsubscribePush(endpoint?: string) {
    return request<{ unsubscribed: boolean; activeSubscriptions: number }>(
      '/push/unsubscribe',
      {
        method: 'DELETE',
        auth: true,
        body: JSON.stringify({ endpoint })
      }
    );
  },

  async sendTestPush() {
    return request<{
      notification: NotificationRecord;
      pushDelivery: { deliveredCount: number; failedCount: number; configured: boolean };
    }>('/push/test', {
      method: 'POST',
      auth: true
    });
  },

  async getNotifications() {
    return request<{ notifications: NotificationRecord[]; unreadCount: number }>(
      '/notifications',
      { auth: true }
    );
  },

  async markNotificationRead(id: string) {
    return request<{ notification: NotificationRecord }>(`/notifications/${id}/read`, {
      method: 'PATCH',
      auth: true
    });
  },

  async markAllNotificationsRead() {
    return request<{ updated: boolean }>('/notifications/read-all', {
      method: 'PATCH',
      auth: true
    });
  },

  async deleteNotification(id: string) {
    return request<{ deleted: boolean }>(`/notifications/${id}`, {
      method: 'DELETE',
      auth: true
    });
  },

  async clearNotifications() {
    return request<{ cleared: boolean }>('/notifications', {
      method: 'DELETE',
      auth: true
    });
  }
};
