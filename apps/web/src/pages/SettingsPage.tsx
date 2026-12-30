import { useState } from 'react';
import { Download, LocateFixed, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  AqiStandard,
  BackgroundMonitoringMode,
  DevicePreferences,
  ResolvedLocation,
  ThemePreference
} from '@atmos/shared';
import { LocationSearchBar } from '../components/LocationSearchBar';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

interface Props {
  onPauseLiveTracking: () => void;
  onRequestGps: () => void;
}

export function SettingsPage({ onPauseLiveTracking, onRequestGps }: Props) {
  const preferences = useAtmosStore((s) => s.preferences);
  const setPreferences = useAtmosStore((s) => s.setPreferences);
  const liveTrackingEnabled = useAtmosStore((s) => s.liveTrackingEnabled);
  const installPrompt = useAtmosStore((s) => s.installPrompt);
  const setInstallPrompt = useAtmosStore((s) => s.setInstallPrompt);
  const isInstalledPwa = useAtmosStore((s) => s.isInstalledPwa);
  const setNotifications = useAtmosStore((s) => s.setNotifications);

  const push = usePushNotifications();
  const [savedLabel, setSavedLabel] = useState<'Home' | 'Work' | 'College' | 'Custom'>('Home');
  const [feedback, setFeedback] = useState<string | null>(null);

  const patchPrefs = async (patch: Partial<DevicePreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    setFeedback(null);
    try {
      await atmosApi.updatePreferences(patch);
      setFeedback('Preferences synchronized.');
    } catch {
      setFeedback('Saved locally (will sync when online).');
    }
  };

  const addSavedLocation = async (loc: ResolvedLocation) => {
    const newItem = {
      id: `${Date.now()}`,
      label: savedLabel,
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      country: loc.country,
      region: loc.region,
      createdAt: new Date().toISOString()
    };
    const nextSaved = [...preferences.savedLocations, newItem].slice(0, 10);
    await patchPrefs({ savedLocations: nextSaved });
  };

  const removeSavedLocation = async (id: string) => {
    const nextSaved = preferences.savedLocations.filter((l) => l.id !== id);
    await patchPrefs({ savedLocations: nextSaved });
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
  };

  const handleDeleteAllData = async () => {
    try {
      await push.disableSmartAlerts();
      await atmosApi.deleteDeviceData();
      setNotifications([], 0);
      setFeedback('All stored device telemetry, preferences, and alert history deleted.');
    } catch {
      setFeedback('Could not delete server data right now.');
    }
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-14">
      <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
          PREFERENCES & PRIVACY
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          ATMOS Configuration
        </h1>
        {feedback && (
          <p role="status" className="mt-2 font-mono text-xs text-[#788D5C]">
            {feedback}
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Units & Appearance */}
          <div className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/50 p-5">
            <h2 className="font-display text-lg font-bold">Display & Units</h2>

            <div>
              <label className="block font-mono text-xs text-[var(--text-muted)]">
                Temperature Unit
              </label>
              <div className="mt-2 flex gap-2">
                {(['celsius', 'fahrenheit'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => patchPrefs({ temperatureUnit: u })}
                    className={`rounded-full px-4 py-2 text-xs font-semibold ${
                      preferences.temperatureUnit === u
                        ? 'bg-[#D5FA52] text-[#111518]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {u === 'celsius' ? 'Celsius (°C)' : 'Fahrenheit (°F)'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-mono text-xs text-[var(--text-muted)]">
                Wind Speed Unit
              </label>
              <div className="mt-2 flex gap-2">
                {(['kmh', 'ms', 'mph'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => patchPrefs({ windSpeedUnit: u })}
                    className={`rounded-full px-4 py-2 text-xs font-semibold ${
                      preferences.windSpeedUnit === u
                        ? 'bg-[#D5FA52] text-[#111518]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {u === 'kmh' ? 'km/h' : u === 'ms' ? 'm/s' : 'mph'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-mono text-xs text-[var(--text-muted)]">
                AQI Standard
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'CPCB_IN', label: 'Indian CPCB (0–500)' },
                    { id: 'US_EPA', label: 'US EPA (0–500)' }
                  ] as Array<{ id: AqiStandard; label: string }>
                ).map((std) => (
                  <button
                    key={std.id}
                    type="button"
                    onClick={() => patchPrefs({ aqiStandard: std.id })}
                    className={`rounded-full px-4 py-2 text-xs font-semibold ${
                      preferences.aqiStandard === std.id
                        ? 'bg-[#D5FA52] text-[#111518]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {std.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-mono text-xs text-[var(--text-muted)]">Theme</label>
              <div className="mt-2 flex gap-2">
                {(['light', 'dark', 'system'] as ThemePreference[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => patchPrefs({ theme: t })}
                    className={`rounded-full px-4 py-2 text-xs font-semibold capitalize ${
                      preferences.theme === t
                        ? 'bg-[#D5FA52] text-[#111518]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="text-sm font-semibold">Reduced Motion</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Disable continuous 3D orbital animation and transitions
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.reducedMotion}
                onChange={(e) => patchPrefs({ reducedMotion: e.target.checked })}
                className="h-5 w-5 accent-[#111518]"
                aria-label="Toggle reduced motion"
              />
            </div>
          </div>

          {/* Alert Thresholds & Background Monitoring */}
          <div className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/50 p-5">
            <h2 className="font-display text-lg font-bold">
              Thresholds & Closed-App Monitoring
            </h2>

            <div>
              <div className="flex justify-between text-xs">
                <span className="font-mono text-[var(--text-muted)]">AQI Alert Threshold</span>
                <span className="font-mono font-bold tabular-nums">
                  {preferences.aqiAlertThreshold} AQI
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={400}
                step={10}
                value={preferences.aqiAlertThreshold}
                onChange={(e) =>
                  patchPrefs({ aqiAlertThreshold: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[#111518] dark:accent-[#D5FA52]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="font-mono text-[var(--text-muted)]">
                  Rain Probability Threshold
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {preferences.rainProbabilityThreshold}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={95}
                step={5}
                value={preferences.rainProbabilityThreshold}
                onChange={(e) =>
                  patchPrefs({ rainProbabilityThreshold: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[#111518] dark:accent-[#D5FA52]"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[var(--text-muted)]">
                Background Monitoring Target (when app closed)
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'last_known', label: 'Last Known Location' },
                    { id: 'home', label: 'Saved Home' },
                    { id: 'work', label: 'Saved Work / College' },
                    { id: 'disabled', label: 'Disabled' }
                  ] as Array<{ id: BackgroundMonitoringMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      patchPrefs({
                        backgroundMonitoring: {
                          ...preferences.backgroundMonitoring,
                          mode: m.id
                        }
                      })
                    }
                    className={`rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                      preferences.backgroundMonitoring.mode === m.id
                        ? 'bg-[#D5FA52] text-[#111518]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                Browser PWAs cannot poll live GPS once closed; background workers evaluate your explicitly authorised last-known or saved place.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-muted)]">
                  Cooldown (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={720}
                  value={preferences.cooldownMinutes}
                  onChange={(e) =>
                    patchPrefs({ cooldownMinutes: Number(e.target.value) || 90 })
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] text-[var(--text-muted)]">
                  Last-Known Expiry (hrs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={preferences.backgroundMonitoring.expiryHours}
                  onChange={(e) =>
                    patchPrefs({
                      backgroundMonitoring: {
                        ...preferences.backgroundMonitoring,
                        expiryHours: Number(e.target.value) || 24
                      }
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Saved Locations Manager */}
        <div className="mt-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold">Saved Monitoring Places</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Add Home, Work, or College locations for one-tap checks and closed-app monitoring.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(['Home', 'Work', 'College', 'Custom'] as const).map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setSavedLabel(lbl)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    savedLabel === lbl
                      ? 'bg-[#111518] text-[#D5FA52] dark:bg-[#D5FA52] dark:text-[#111518]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 max-w-lg">
            <LocationSearchBar
              onSelectLocation={addSavedLocation}
              onRequestGps={onRequestGps}
              compact
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {preferences.savedLocations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5"
              >
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#718398]">
                    {loc.label}
                  </span>
                  <p className="text-sm font-semibold">{loc.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeSavedLocation(loc.id)}
                  aria-label={`Remove ${loc.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[#FF785B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* PWA & Privacy Controls */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/50 p-5">
            <h2 className="font-display text-lg font-bold">Install ATMOS App</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Install ATMOS as a standalone Progressive Web App with offline cached weather fallback and OS push support.
            </p>
            <div className="mt-4">
              {isInstalledPwa ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D5FA52] px-4 py-2 text-xs font-semibold text-[#111518]">
                  <ShieldCheck className="h-4 w-4" /> Installed as standalone app
                </span>
              ) : installPrompt ? (
                <button
                  type="button"
                  onClick={handleInstall}
                  className="inline-flex items-center gap-2 rounded-full bg-[#D5FA52] px-5 py-2.5 text-xs font-bold text-[#111518]"
                >
                  <Download className="h-4 w-4" />
                  <span>Install ATMOS</span>
                </button>
              ) : (
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  Use your browser&apos;s &ldquo;Install App&rdquo; or Safari &ldquo;Add to Home Screen&rdquo; menu when available.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#FF785B]/35 bg-[var(--bg-page)]/50 p-5">
            <h2 className="font-display text-lg font-bold">Privacy & Data Controls</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              ATMOS never stores continuous GPS travel history. Pause live tracking or permanently wipe this device&apos;s stored record anytime.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {liveTrackingEnabled ? (
                <button
                  type="button"
                  onClick={onPauseLiveTracking}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>Pause Live Tracking</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>Resume Live Tracking</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDeleteAllData}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF785B] px-4 py-2 text-xs font-bold text-[#111518]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Stored Device Data</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
