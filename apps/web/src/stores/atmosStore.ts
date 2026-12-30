import { create } from 'zustand';
import type {
  Coordinates,
  DevicePreferences,
  EnvironmentalSnapshot,
  LocationTrackingState,
  NotificationRecord,
  TemperatureUnit,
  WindSpeedUnit
} from '@atmos/shared';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export const DEFAULT_PREFERENCES: DevicePreferences = {
  temperatureUnit: 'celsius',
  windSpeedUnit: 'kmh',
  aqiStandard: 'CPCB_IN',
  rainProbabilityThreshold: 60,
  aqiAlertThreshold: 150,
  enabledCategories: {
    aqi: true,
    rain: true,
    severeWeather: true,
    uvAndHeat: true,
    locationChange: true
  },
  cooldownMinutes: 90,
  quietHours: {
    enabled: false,
    startHour: 23,
    endHour: 7
  },
  backgroundMonitoring: {
    mode: 'last_known',
    expiryHours: 24
  },
  savedLocations: [],
  theme: 'system',
  reducedMotion: false
};

interface AtmosState {
  locationState: LocationTrackingState;
  activeQuery: { lat?: number; lon?: number; city?: string };
  lastGpsFix: Coordinates | null;
  liveTrackingEnabled: boolean;
  monitoringStatus: 'active' | 'paused' | 'expired';
  activePushSubscriptions: number;
  snapshot: EnvironmentalSnapshot | null;
  isCachedFallback: boolean;
  cachedSavedAt: string | null;
  isOffline: boolean;
  preferences: DevicePreferences;
  notifications: NotificationRecord[];
  unreadCount: number;
  notificationDrawerOpen: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  isInstalledPwa: boolean;

  setLocationState: (state: LocationTrackingState) => void;
  setActiveCoordinates: (coords: Coordinates, isLive: boolean) => void;
  setManualLocation: (cityOrCoords: { lat?: number; lon?: number; city?: string }) => void;
  setLiveTrackingEnabled: (enabled: boolean) => void;
  setSnapshot: (snapshot: EnvironmentalSnapshot, cachedFallback?: boolean, savedAt?: string | null) => void;
  setIsOffline: (offline: boolean) => void;
  setPreferences: (prefs: DevicePreferences) => void;
  setDevicePushStatus: (status: 'active' | 'paused' | 'expired', count: number) => void;
  setNotifications: (list: NotificationRecord[], unreadCount?: number) => void;
  prependNotifications: (items: NotificationRecord[]) => void;
  setNotificationDrawerOpen: (open: boolean) => void;
  setInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setIsInstalledPwa: (installed: boolean) => void;
}

export const useAtmosStore = create<AtmosState>((set) => ({
  locationState: 'detecting',
  activeQuery: { city: 'Pune' },
  lastGpsFix: null,
  liveTrackingEnabled: false,
  monitoringStatus: 'paused',
  activePushSubscriptions: 0,
  snapshot: null,
  isCachedFallback: false,
  cachedSavedAt: null,
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
  preferences: DEFAULT_PREFERENCES,
  notifications: [],
  unreadCount: 0,
  notificationDrawerOpen: false,
  installPrompt: null,
  isInstalledPwa:
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true),

  setLocationState: (locationState) => set({ locationState }),
  setActiveCoordinates: (coords, isLive) =>
    set({
      lastGpsFix: coords,
      activeQuery: { lat: coords.lat, lon: coords.lon },
      locationState: isLive ? 'live' : 'last_known'
    }),
  setManualLocation: (cityOrCoords) =>
    set({
      activeQuery: cityOrCoords,
      locationState: 'manual'
    }),
  setLiveTrackingEnabled: (liveTrackingEnabled) => set({ liveTrackingEnabled }),
  setSnapshot: (snapshot, isCachedFallback = false, cachedSavedAt = null) =>
    set({ snapshot, isCachedFallback, cachedSavedAt }),
  setIsOffline: (isOffline) => set({ isOffline }),
  setPreferences: (preferences) => set({ preferences }),
  setDevicePushStatus: (monitoringStatus, activePushSubscriptions) =>
    set({ monitoringStatus, activePushSubscriptions }),
  setNotifications: (notifications, unreadCount) =>
    set({
      notifications,
      unreadCount:
        typeof unreadCount === 'number'
          ? unreadCount
          : notifications.filter((n) => !n.read).length
    }),
  prependNotifications: (items) =>
    set((state) => {
      if (!items.length) return state;
      const existingIds = new Set(state.notifications.map((n) => n.id));
      const fresh = items.filter((i) => !existingIds.has(i.id));
      const merged = [...fresh, ...state.notifications];
      return {
        notifications: merged,
        unreadCount: merged.filter((n) => !n.read).length
      };
    }),
  setNotificationDrawerOpen: (notificationDrawerOpen) => set({ notificationDrawerOpen }),
  setInstallPrompt: (installPrompt) => set({ installPrompt }),
  setIsInstalledPwa: (isInstalledPwa) => set({ isInstalledPwa })
}));

export function formatTemperature(tempC: number, unit: TemperatureUnit): string {
  if (unit === 'fahrenheit') {
    return `${Math.round((tempC * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(tempC)}°C`;
}

export function convertTempNumber(tempC: number, unit: TemperatureUnit): number {
  return unit === 'fahrenheit' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
}

export function formatWindSpeed(ms: number, unit: WindSpeedUnit): string {
  if (unit === 'ms') return `${ms.toFixed(1)} m/s`;
  if (unit === 'mph') return `${Math.round(ms * 2.23694)} mph`;
  return `${(Math.round(ms * 3.6 * 10) / 10)} km/h`;
}
