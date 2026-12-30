import { useCallback, useEffect, useRef } from 'react';
import { evaluateSignificantMove, type Coordinates } from '@atmos/shared';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

export function useGeolocation() {
  const locationState = useAtmosStore((s) => s.locationState);
  const lastGpsFix = useAtmosStore((s) => s.lastGpsFix);
  const liveTrackingEnabled = useAtmosStore((s) => s.liveTrackingEnabled);
  const monitoringStatus = useAtmosStore((s) => s.monitoringStatus);
  const setLocationState = useAtmosStore((s) => s.setLocationState);
  const setActiveCoordinates = useAtmosStore((s) => s.setActiveCoordinates);
  const setLiveTrackingEnabled = useAtmosStore((s) => s.setLiveTrackingEnabled);
  const prependNotifications = useAtmosStore((s) => s.prependNotifications);

  const watchIdRef = useRef<number | null>(null);
  const lastFixRef = useRef<Coordinates | null>(lastGpsFix);
  lastFixRef.current = lastGpsFix;

  const syncLocationToServer = useCallback(
    async (coords: Coordinates) => {
      try {
        const res = await atmosApi.updateDeviceLocation({
          lat: coords.lat,
          lon: coords.lon,
          accuracy: coords.accuracy,
          monitoringConsent: monitoringStatus === 'active',
          source: 'gps_active'
        });
        if (res.generatedAlerts?.length) {
          prependNotifications(res.generatedAlerts);
        }
      } catch {
        // Offline or server unavailable; local dashboard still functions
      }
    },
    [monitoringStatus, prependNotifications]
  );

  const handlePosition = useCallback(
    (pos: GeolocationPosition, isLiveWatch: boolean) => {
      const nextFix: Coordinates = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: new Date(pos.timestamp || Date.now()).toISOString()
      };

      const evaluation = evaluateSignificantMove(lastFixRef.current, nextFix, {
        thresholdMeters: 500,
        minIntervalMs: 60_000,
        maxAcceptableAccuracyMeters: 2500
      });

      if (evaluation.reason === 'low_accuracy_ignored') {
        setLocationState('low_accuracy');
        return;
      }

      if (evaluation.shouldRefresh || !isLiveWatch) {
        setActiveCoordinates(nextFix, isLiveWatch);
        void syncLocationToServer(nextFix);
      }
    },
    [setActiveCoordinates, setLocationState, syncLocationToServer]
  );

  const handleGeoError = useCallback(
    (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) {
        setLocationState('denied');
        setLiveTrackingEnabled(false);
      } else {
        setLocationState('unavailable');
      }
    },
    [setLiveTrackingEnabled, setLocationState]
  );

  const requestCurrentLocation = useCallback(
    (enableWatch = true) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setLocationState('unavailable');
        return;
      }

      setLocationState('detecting');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handlePosition(pos, enableWatch);
          if (enableWatch) {
            setLiveTrackingEnabled(true);
          }
        },
        handleGeoError,
        {
          enableHighAccuracy: true,
          timeout: 12_000,
          maximumAge: 60_000
        }
      );
    },
    [handleGeoError, handlePosition, setLiveTrackingEnabled, setLocationState]
  );

  const pauseLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTrackingEnabled(false);
    if (lastFixRef.current) {
      setLocationState('last_known');
    }
  }, [setLiveTrackingEnabled, setLocationState]);

  // Check existing permission on mount without nagging if prompt/denied
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationState('unavailable');
      return;
    }

    let cancelled = false;
    if ('permissions' in navigator && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (cancelled) return;
          if (status.state === 'granted') {
            requestCurrentLocation(true);
          } else if (status.state === 'denied') {
            setLocationState('denied');
          } else {
            // 'prompt' — keep manual/default until user clicks Enable Location
            setLocationState('manual');
          }
        })
        .catch(() => {
          setLocationState('manual');
        });
    } else {
      setLocationState('manual');
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Manage watchPosition when liveTrackingEnabled is active
  useEffect(() => {
    if (!liveTrackingEnabled || !('geolocation' in navigator)) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => handlePosition(pos, true),
      handleGeoError,
      {
        enableHighAccuracy: true,
        timeout: 15_000,
        maximumAge: 30_000
      }
    );

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && liveTrackingEnabled) {
        navigator.geolocation.getCurrentPosition(
          (pos) => handlePosition(pos, true),
          () => {
            if (lastFixRef.current?.timestamp) {
              const ageMs = Date.now() - Date.parse(lastFixRef.current.timestamp);
              if (ageMs > 30 * 60_000) {
                setLocationState('outdated');
              }
            }
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 }
        );
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [handleGeoError, handlePosition, liveTrackingEnabled, setLocationState]);

  return {
    locationState,
    liveTrackingEnabled,
    lastGpsFix,
    requestCurrentLocation,
    pauseLiveTracking
  };
}
