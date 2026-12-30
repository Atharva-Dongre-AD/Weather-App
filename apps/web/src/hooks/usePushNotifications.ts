import { useCallback, useEffect, useState } from 'react';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function usePushNotifications() {
  const activePushSubscriptions = useAtmosStore((s) => s.activePushSubscriptions);
  const setDevicePushStatus = useAtmosStore((s) => s.setDevicePushStatus);
  const prependNotifications = useAtmosStore((s) => s.prependNotifications);

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const iosInstallRequired = isIosNonStandalone();

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      setPermission(Notification.permission);
    }
  }, []);

  const enableSmartAlerts = useCallback(async () => {
    setError(null);
    setStatusMessage(null);

    if (iosInstallRequired) {
      setError(
        'On iOS/iPadOS, add ATMOS to your Home Screen first (Share → Add to Home Screen), then enable native push alerts from the installed app.'
      );
      return false;
    }

    if (!isSupported) {
      setError(
        'This browser does not support Web Push notifications. In-app alerts remain active while ATMOS is open.'
      );
      return false;
    }

    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);

      if (perm !== 'granted') {
        setError(
          'Notification permission was not granted. You can enable it later in browser site settings.'
        );
        return false;
      }

      const registration = await navigator.serviceWorker.ready;
      const { vapidPublicKey, configured } = await atmosApi.getVapidKey();

      if (!configured || !vapidPublicKey) {
        setError(
          'Server VAPID keys are not configured yet. Configure VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the backend.'
        );
        return false;
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const keyBytes = urlBase64ToUint8Array(vapidPublicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes as BufferSource
        });
      }

      const json = subscription.toJSON();
      await atmosApi.subscribePush(json);
      setDevicePushStatus('active', Math.max(1, activePushSubscriptions));

      // Send a genuine verification push notification
      const testRes = await atmosApi.sendTestPush();
      prependNotifications([testRes.notification]);

      if (testRes.pushDelivery.deliveredCount > 0) {
        setStatusMessage(
          'Native OS push alerts enabled and verified. A test notification has been delivered.'
        );
      } else {
        setStatusMessage(
          'Subscription saved. If your browser or OS blocks background push in this environment, alerts also appear in your Alert Centre.'
        );
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to enable push alerts.';
      setError(msg);
      return false;
    } finally {
      setBusy(false);
    }
  }, [activePushSubscriptions, iosInstallRequired, isSupported, prependNotifications, setDevicePushStatus]);

  const disableSmartAlerts = useCallback(async () => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      let endpoint: string | undefined;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe();
        }
      }
      await atmosApi.unsubscribePush(endpoint);
      setDevicePushStatus('paused', 0);
      setStatusMessage('Push notifications unsubscribed for this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unsubscribe.');
    } finally {
      setBusy(false);
    }
  }, [setDevicePushStatus]);

  const sendTestAlert = useCallback(async () => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await atmosApi.sendTestPush();
      prependNotifications([res.notification]);
      if (res.pushDelivery.deliveredCount > 0) {
        setStatusMessage('Test system push notification delivered.');
      } else if (!res.pushDelivery.configured) {
        setStatusMessage('Saved to Alert Centre (VAPID keys not configured on server).');
      } else {
        setStatusMessage(
          'Saved to Alert Centre. Subscribe this browser with "Enable Smart Alerts" for native OS push delivery.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test alert.');
    } finally {
      setBusy(false);
    }
  }, [prependNotifications]);

  return {
    isSupported,
    iosInstallRequired,
    permission,
    busy,
    statusMessage,
    error,
    isSubscribed: activePushSubscriptions > 0 && permission === 'granted',
    enableSmartAlerts,
    disableSmartAlerts,
    sendTestAlert
  };
}
