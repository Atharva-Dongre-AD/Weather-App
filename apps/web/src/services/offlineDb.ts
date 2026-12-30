import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  DevicePreferences,
  EnvironmentalSnapshot,
  NotificationRecord
} from '@atmos/shared';

interface AtmosDbSchema extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
  snapshots: {
    key: string;
    value: {
      key: string;
      snapshot: EnvironmentalSnapshot;
      savedAt: string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<AtmosDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<AtmosDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AtmosDbSchema>('atmos-offline-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'key' });
        }
      }
    });
  }
  return dbPromise;
}

export interface DeviceCredentials {
  deviceId: string;
  deviceToken: string;
}

export async function getStoredDeviceCredentials(): Promise<DeviceCredentials | null> {
  try {
    const db = await getDb();
    const creds = await db.get('kv', 'deviceCredentials');
    if (creds && typeof creds === 'object' && 'deviceId' in creds && 'deviceToken' in creds) {
      return creds as DeviceCredentials;
    }
  } catch {
    // Fallback to localStorage if IDB restricted
    const raw = localStorage.getItem('atmos_device_creds');
    if (raw) return JSON.parse(raw) as DeviceCredentials;
  }
  return null;
}

export async function setStoredDeviceCredentials(creds: DeviceCredentials | null): Promise<void> {
  try {
    const db = await getDb();
    if (creds) {
      await db.put('kv', creds, 'deviceCredentials');
      localStorage.setItem('atmos_device_creds', JSON.stringify(creds));
    } else {
      await db.delete('kv', 'deviceCredentials');
      localStorage.removeItem('atmos_device_creds');
    }
  } catch {
    if (creds) {
      localStorage.setItem('atmos_device_creds', JSON.stringify(creds));
    } else {
      localStorage.removeItem('atmos_device_creds');
    }
  }
}

export async function saveCachedSnapshot(snapshot: EnvironmentalSnapshot): Promise<void> {
  try {
    const db = await getDb();
    await db.put('snapshots', {
      key: 'latest',
      snapshot,
      savedAt: new Date().toISOString()
    });
  } catch {
    // Ignore IDB quota errors cleanly
  }
}

export async function getLatestCachedSnapshot(): Promise<{
  snapshot: EnvironmentalSnapshot;
  savedAt: string;
} | null> {
  try {
    const db = await getDb();
    const record = await db.get('snapshots', 'latest');
    return record ? { snapshot: record.snapshot, savedAt: record.savedAt } : null;
  } catch {
    return null;
  }
}

export async function saveCachedPreferences(prefs: DevicePreferences): Promise<void> {
  try {
    const db = await getDb();
    await db.put('kv', prefs, 'preferences');
  } catch {
    // noop
  }
}

export async function getCachedPreferences(): Promise<DevicePreferences | null> {
  try {
    const db = await getDb();
    const prefs = await db.get('kv', 'preferences');
    return (prefs as DevicePreferences | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveCachedNotifications(list: NotificationRecord[]): Promise<void> {
  try {
    const db = await getDb();
    await db.put('kv', list, 'notifications');
  } catch {
    // noop
  }
}

export async function getCachedNotifications(): Promise<NotificationRecord[]> {
  try {
    const db = await getDb();
    const list = await db.get('kv', 'notifications');
    return Array.isArray(list) ? (list as NotificationRecord[]) : [];
  } catch {
    return [];
  }
}
