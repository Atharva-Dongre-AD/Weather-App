import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { AqiStandard, EnvironmentalSnapshot } from '@atmos/shared';
import { AqiSemicircleGauge } from '../components/MetricVisuals';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

interface Props {
  snapshot: EnvironmentalSnapshot | null;
  onRefreshSnapshot: () => void;
}

export function AirQualityPage({ snapshot, onRefreshSnapshot }: Props) {
  const preferences = useAtmosStore((s) => s.preferences);
  const setPreferences = useAtmosStore((s) => s.setPreferences);

  const changeStandard = async (standard: AqiStandard) => {
    setPreferences({ ...preferences, aqiStandard: standard });
    try {
      await atmosApi.updatePreferences({ aqiStandard: standard });
    } catch {
      // local update still applies
    }
    onRefreshSnapshot();
  };

  if (!snapshot) {
    return (
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center">
        <p className="font-display text-xl font-bold">Loading air intelligence...</p>
      </div>
    );
  }

  const { airQuality } = snapshot;

  return (
    <div className="space-y-6 pb-24 lg:pb-14">
      <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
              AIR INTELLIGENCE / 02
            </span>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-5xl">
              {snapshot.location.name} Air Quality
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {airQuality.providerAttribution} · Observed{' '}
              {new Date(airQuality.observedAt).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="AQI Standard selector">
            {(
              [
                { id: 'CPCB_IN', label: 'Indian CPCB (0–500)' },
                { id: 'US_EPA', label: 'US EPA (0–500)' }
              ] as const
            ).map((std) => (
              <button
                key={std.id}
                type="button"
                onClick={() => changeStandard(std.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  preferences.aqiStandard === std.id
                    ? 'bg-[#D5FA52] text-[#111518]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                }`}
              >
                {std.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/60 p-6 lg:col-span-4">
            <AqiSemicircleGauge
              aqiValue={airQuality.aqiValue}
              standard={airQuality.standard}
              standardLabel={airQuality.standardLabel}
              scaleRangeLabel={airQuality.scaleRangeLabel}
              categoryLevel={airQuality.categoryLevel}
              categoryLabel={airQuality.categoryLabel}
            />
            {airQuality.sufficiencyNote && (
              <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
                {airQuality.sufficiencyNote}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-8">
            {airQuality.pollutants.map((p) => (
              <div
                key={p.code}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/55 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold">{p.label}</span>
                  {typeof p.subIndex === 'number' && (
                    <span className="rounded-full bg-black/8 px-2 py-0.5 font-mono text-[10px] dark:bg-white/10">
                      Sub-index {p.subIndex}
                    </span>
                  )}
                </div>
                <p className="mt-4 font-display text-3xl font-bold tabular-nums">
                  {p.value !== null ? p.value.toFixed(p.code === 'co' ? 2 : 1) : '—'}
                </p>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">{p.unit}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/50 px-4 py-2.5 font-mono text-xs text-[var(--text-muted)]">
          Precision note: {airQuality.spatialPrecisionNote}
        </p>

        {airQuality.hourlyTrend && airQuality.hourlyTrend.length > 0 && (
          <div className="mt-6">
            <h2 className="font-display text-lg font-bold">Hourly AQI & Particulate Trend</h2>
            <div className="mt-3 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={airQuality.hourlyTrend.map((pt) => ({
                    ...pt,
                    label: new Date(pt.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,131,152,0.18)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151B20',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      color: '#F4F5EF',
                      fontSize: '12px'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="aqi"
                    name={`AQI (${airQuality.standardLabel})`}
                    stroke="#D5FA52"
                    fill="#D5FA52"
                    fillOpacity={0.22}
                    strokeWidth={2.5}
                    connectNulls
                  />
                  <Area
                    type="monotone"
                    dataKey="pm25"
                    name="PM2.5 (µg/m³)"
                    stroke="#FF785B"
                    fill="#FF785B"
                    fillOpacity={0.12}
                    strokeWidth={2}
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
