import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Calendar, CloudRain, Droplets, Thermometer, Wind } from 'lucide-react';
import type { EnvironmentalSnapshot } from '@atmos/shared';
import {
  convertTempNumber,
  formatTemperature,
  formatWindSpeed,
  useAtmosStore
} from '../stores/atmosStore';

type MetricTab = 'temperature' | 'precipitation' | 'wind' | 'humidity' | 'aqi';

interface Props {
  snapshot: EnvironmentalSnapshot | null;
}

export function ForecastPage({ snapshot }: Props) {
  const [metric, setMetric] = useState<MetricTab>('temperature');
  const [selectedHourIdx, setSelectedHourIdx] = useState<number>(0);
  const preferences = useAtmosStore((s) => s.preferences);

  const hourlyData = useMemo(() => {
    if (!snapshot) return [];
    const aqMap = new Map(
      (snapshot.airQuality.hourlyTrend ?? []).map((pt) => [
        pt.time.slice(0, 13),
        pt.aqi
      ])
    );

    return snapshot.forecast.hourly.slice(0, 24).map((h, idx) => {
      const hourDate = new Date(h.time);
      const label = hourDate.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      return {
        idx,
        label,
        rawTime: h.time,
        temp: convertTempNumber(h.temperatureC, preferences.temperatureUnit),
        feelsLike: convertTempNumber(
          h.feelsLikeC ?? h.temperatureC,
          preferences.temperatureUnit
        ),
        rainProb: h.precipitationProbability ?? 0,
        rainMm: h.precipitationMm ?? 0,
        windKmh: Math.round((h.windSpeedMs ?? 0) * 3.6),
        humidity: h.humidityPercent ?? 0,
        aqi: aqMap.get(h.time.slice(0, 13)) ?? null,
        conditionLabel: h.conditionLabel
      };
    });
  }, [snapshot, preferences.temperatureUnit]);

  if (!snapshot) {
    return (
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center">
        <p className="font-display text-xl font-bold">Loading forecast data...</p>
      </div>
    );
  }

  const selectedHour = hourlyData[selectedHourIdx] ?? hourlyData[0];

  const tabs: Array<{ id: MetricTab; label: string; icon: typeof Thermometer }> = [
    { id: 'temperature', label: 'Temperature', icon: Thermometer },
    { id: 'precipitation', label: 'Rain Prob %', icon: CloudRain },
    { id: 'wind', label: 'Wind km/h', icon: Wind },
    { id: 'humidity', label: 'Humidity %', icon: Droplets },
    { id: 'aqi', label: 'AQI Trend', icon: Calendar }
  ];

  return (
    <div className="space-y-6 pb-24 lg:pb-14">
      <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
              FORECAST SYSTEM / 03
            </span>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-5xl">
              {snapshot.location.name} Forecast
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {snapshot.forecast.providerAttribution}
              {snapshot.forecast.supportsMinutelyResolution
                ? ' · 15-min precipitation resolution active'
                : ' · Hourly resolution'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = metric === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMetric(t.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#111518] text-[#D5FA52] dark:bg-[#D5FA52] dark:text-[#111518]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Chart */}
        <div className="mt-6 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {metric === 'precipitation' ? (
              <BarChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,131,152,0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151B20',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    color: '#F4F5EF',
                    fontSize: '12px'
                  }}
                />
                <Bar dataKey="rainProb" name="Rain Probability (%)" fill="#91B6E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            ) : (
              <AreaChart data={hourlyData}>
                <defs>
                  <linearGradient id="atmosChartFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D5FA52" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#D5FA52" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,131,152,0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151B20',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    color: '#F4F5EF',
                    fontSize: '12px'
                  }}
                />
                {metric === 'temperature' && (
                  <Area
                    type="monotone"
                    dataKey="temp"
                    name={`Temperature (${preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C'})`}
                    stroke="#788D5C"
                    strokeWidth={2.5}
                    fill="url(#atmosChartFill)"
                  />
                )}
                {metric === 'wind' && (
                  <Area
                    type="monotone"
                    dataKey="windKmh"
                    name="Wind Speed (km/h)"
                    stroke="#718398"
                    strokeWidth={2.5}
                    fill="url(#atmosChartFill)"
                  />
                )}
                {metric === 'humidity' && (
                  <Area
                    type="monotone"
                    dataKey="humidity"
                    name="Humidity (%)"
                    stroke="#91B6E5"
                    strokeWidth={2.5}
                    fill="url(#atmosChartFill)"
                  />
                )}
                {metric === 'aqi' && (
                  <Area
                    type="monotone"
                    dataKey="aqi"
                    name={`AQI (${snapshot.airQuality.standardLabel})`}
                    stroke="#FF785B"
                    strokeWidth={2.5}
                    fill="url(#atmosChartFill)"
                    connectNulls
                  />
                )}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Scrollable Hourly Inspection Timeline */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
              24-Hour Scrollable Timeline
            </span>
            {selectedHour && (
              <span className="font-mono text-xs text-[var(--text-primary)]">
                Selected: {selectedHour.label} · {selectedHour.conditionLabel} · Rain{' '}
                {selectedHour.rainProb}%
              </span>
            )}
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x">
            {hourlyData.map((h) => {
              const isSelected = h.idx === selectedHourIdx;
              return (
                <button
                  key={h.rawTime}
                  type="button"
                  onClick={() => setSelectedHourIdx(h.idx)}
                  className={`snap-start shrink-0 min-w-[92px] rounded-2xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#D5FA52] bg-[#151B20] text-[#F4F5EF]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-page)]/65 hover:border-[var(--border-strong)]'
                  }`}
                >
                  <p className="font-mono text-[11px] opacity-75">{h.label}</p>
                  <p className="mt-1.5 font-display text-xl font-bold tabular-nums">
                    {h.temp}°
                  </p>
                  <p className="mt-1 truncate text-[11px] opacity-80">{h.conditionLabel}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#91B6E5]">
                    {h.rainProb}% rain
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 7-Day Daily Breakdown */}
      <section
        aria-label="7-Day Daily Forecast"
        className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
      >
        <h2 className="font-display text-2xl font-bold">7-Day Outlook</h2>
        <div className="mt-4 divide-y divide-[var(--border-hairline)]">
          {snapshot.forecast.daily.map((day) => (
            <div
              key={day.date}
              className="grid grid-cols-2 items-center gap-3 py-3.5 sm:grid-cols-5"
            >
              <span className="font-medium">
                {new Date(day.date).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric'
                })}
              </span>
              <span className="text-sm text-[var(--text-muted)]">{day.conditionLabel}</span>
              <span className="font-mono text-xs text-[#91B6E5] tabular-nums">
                {typeof day.precipitationProbabilityMax === 'number'
                  ? `${day.precipitationProbabilityMax}% precip`
                  : '—'}
              </span>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                {typeof day.windSpeedMaxMs === 'number'
                  ? `Max ${formatWindSpeed(day.windSpeedMaxMs, preferences.windSpeedUnit)}`
                  : ''}
              </span>
              <span className="text-right font-display text-base font-bold tabular-nums">
                {formatTemperature(day.tempMaxC, preferences.temperatureUnit)}{' '}
                <span className="font-normal text-[var(--text-muted)]">
                  / {formatTemperature(day.tempMinC, preferences.temperatureUnit)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
