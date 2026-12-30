import { lazy, Suspense, useCallback, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import type { ResolvedLocation } from '@atmos/shared';
import { NavigationShell } from './components/NavigationShell';
import { useGeolocation } from './hooks/useGeolocation';
import { useThemeSync } from './hooks/useTheme';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { atmosApi } from './services/apiClient';
import {
  getCachedNotifications,
  getCachedPreferences,
  getLatestCachedSnapshot,
  saveCachedNotifications,
  saveCachedPreferences,
  saveCachedSnapshot
} from './services/offlineDb';
import { type BeforeInstallPromptEvent, useAtmosStore } from './stores/atmosStore';

const ForecastPage = lazy(() =>
  import('./pages/ForecastPage').then((m) => ({ default: m.ForecastPage }))
);
const AirQualityPage = lazy(() =>
  import('./pages/AirQualityPage').then((m) => ({ default: m.AirQualityPage }))
);
const ExploreMapPage = lazy(() =>
  import('./pages/ExploreMapPage').then((m) => ({ default: m.ExploreMapPage }))
);
const AlertsPage = lazy(() =>
  import('./pages/AlertsPage').then((m) => ({ default: m.AlertsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

function AtmosShell() {
  useThemeSync();
  const geo = useGeolocation();

  const activeQuery = useAtmosStore((s) => s.activeQuery);
  const preferences = useAtmosStore((s) => s.preferences);
  const snapshot = useAtmosStore((s) => s.snapshot);
  const setSnapshot = useAtmosStore((s) => s.setSnapshot);
  const setManualLocation = useAtmosStore((s) => s.setManualLocation);
  const setIsOffline = useAtmosStore((s) => s.setIsOffline);
  const setPreferences = useAtmosStore((s) => s.setPreferences);
  const setDevicePushStatus = useAtmosStore((s) => s.setDevicePushStatus);
  const setNotifications = useAtmosStore((s) => s.setNotifications);
  const setInstallPrompt = useAtmosStore((s) => s.setInstallPrompt);
  const setIsInstalledPwa = useAtmosStore((s) => s.setIsInstalledPwa);

  // Hydrate offline IndexedDB cache + listen for online/offline + PWA install prompt
  useEffect(() => {
    void (async () => {
      const [cachedSnap, cachedPrefs, cachedNotifs] = await Promise.all([
        getLatestCachedSnapshot(),
        getCachedPreferences(),
        getCachedNotifications()
      ]);
      if (cachedPrefs) setPreferences(cachedPrefs);
      if (cachedNotifs.length) setNotifications(cachedNotifs);
      if (cachedSnap && !useAtmosStore.getState().snapshot) {
        setSnapshot(cachedSnap.snapshot, true, cachedSnap.savedAt);
      }

      // Sync live preferences & notifications from backend
      try {
        const [prefsRes, notifRes] = await Promise.all([
          atmosApi.getPreferences(),
          atmosApi.getNotifications()
        ]);
        setPreferences(prefsRes.preferences);
        await saveCachedPreferences(prefsRes.preferences);
        setDevicePushStatus(
          prefsRes.deviceStatus.monitoringStatus,
          prefsRes.deviceStatus.activePushSubscriptions
        );
        setNotifications(notifRes.notifications, notifRes.unreadCount);
        await saveCachedNotifications(notifRes.notifications);
      } catch {
        // Offline or server not started yet
      }
    })();

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setIsInstalledPwa(true);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [
    setDevicePushStatus,
    setInstallPrompt,
    setIsInstalledPwa,
    setIsOffline,
    setNotifications,
    setPreferences,
    setSnapshot
  ]);

  const snapshotQuery = useQuery({
    queryKey: [
      'snapshot',
      activeQuery.lat,
      activeQuery.lon,
      activeQuery.city,
      preferences.aqiStandard
    ],
    queryFn: async ({ signal }) => {
      const data = await atmosApi.getSnapshot(
        {
          lat: activeQuery.lat,
          lon: activeQuery.lon,
          city: activeQuery.city,
          aqiStandard: preferences.aqiStandard
        },
        signal
      );
      setSnapshot(data, false, null);
      await saveCachedSnapshot(data);
      return data;
    },
    refetchInterval: 5 * 60_000, // 5-minute normal environmental refresh
    staleTime: 60_000
  });

  // Fall back gracefully to IndexedDB if live query errors while offline
  useEffect(() => {
    if (snapshotQuery.isError && !snapshot) {
      void getLatestCachedSnapshot().then((cached) => {
        if (cached) {
          setSnapshot(cached.snapshot, true, cached.savedAt);
        }
      });
    }
  }, [snapshotQuery.isError, snapshot, setSnapshot]);

  const handleSelectLocation = useCallback(
    (loc: ResolvedLocation) => {
      geo.pauseLiveTracking();
      setManualLocation({ lat: loc.lat, lon: loc.lon });
    },
    [geo, setManualLocation]
  );

  const errorMessage =
    snapshotQuery.error instanceof Error
      ? snapshotQuery.error.message
      : snapshotQuery.isError
        ? 'Failed to fetch environmental telemetry.'
        : null;

  return (
    <MotionConfig reducedMotion={preferences.reducedMotion ? 'user' : 'never'}>
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
        <NavigationShell />
        <main className="mx-auto max-w-[1600px] px-4 pt-5 sm:px-6 lg:px-12">
          <Suspense
            fallback={
              <div className="h-96 animate-pulse rounded-3xl bg-[var(--bg-surface)]" />
            }
          >
            <Routes>
              <Route
                path="/"
                element={
                  <LandingPage
                    snapshot={snapshot}
                    loading={snapshotQuery.isLoading}
                    error={errorMessage}
                    onRetry={() => snapshotQuery.refetch()}
                    onSelectLocation={handleSelectLocation}
                    onRequestGps={() => geo.requestCurrentLocation(true)}
                  />
                }
              />
              <Route
                path="/dashboard"
                element={
                  <DashboardPage
                    snapshot={snapshot}
                    loading={snapshotQuery.isLoading}
                    error={errorMessage}
                    onRetry={() => snapshotQuery.refetch()}
                    onSelectLocation={handleSelectLocation}
                    onRequestGps={() => geo.requestCurrentLocation(true)}
                  />
                }
              />
              <Route path="/forecast" element={<ForecastPage snapshot={snapshot} />} />
              <Route
                path="/air-quality"
                element={
                  <AirQualityPage
                    snapshot={snapshot}
                    onRefreshSnapshot={() => snapshotQuery.refetch()}
                  />
                }
              />
              <Route
                path="/explore"
                element={
                  <ExploreMapPage
                    snapshot={snapshot}
                    onSelectLocation={handleSelectLocation}
                    onRequestGps={() => geo.requestCurrentLocation(true)}
                  />
                }
              />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route
                path="/settings"
                element={
                  <SettingsPage
                    onPauseLiveTracking={geo.pauseLiveTracking}
                    onRequestGps={() => geo.requestCurrentLocation(true)}
                  />
                }
              />
            </Routes>
          </Suspense>
        </main>
      </div>
    </MotionConfig>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AtmosShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
