import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Compass,
  Droplets,
  Eye,
  Gauge,
  Navigation,
  ShieldAlert,
  Sparkles,
  Sunrise,
  Umbrella,
  Wind
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatCoordinates,
  type EnvironmentalSnapshot
} from '@atmos/shared';
import {
  AqiSemicircleGauge,
  HumidityVessel,
  PressureSpark,
  RainTimelineMini,
  SolarArcGauge,
  UvExposureScale,
  WindCompass
} from '../components/MetricVisuals';
import { LocationStatusBadge } from '../components/LocationStatusBadge';
import { atmosApi } from '../services/apiClient';
import {
  formatTemperature,
  formatWindSpeed,
  useAtmosStore
} from '../stores/atmosStore';

interface Props {
  snapshot: EnvironmentalSnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onEnableLocation: () => void;
}

export function DashboardBento({
  snapshot,
  loading,
  error,
  onRetry,
  onEnableLocation
}: Props) {
  const preferences = useAtmosStore((s) => s.preferences);
  const locationState = useAtmosStore((s) => s.locationState);
  const activeQuery = useAtmosStore((s) => s.activeQuery);

  const recQuery = useQuery({
    queryKey: [
      'recommendations',
      activeQuery.lat,
      activeQuery.lon,
      activeQuery.city,
      preferences.aqiStandard
    ],
    queryFn: ({ signal }) =>
      atmosApi.getRecommendations(
        { ...activeQuery, aqiStandard: preferences.aqiStandard },
        signal
      ),
    enabled: Boolean(snapshot),
    staleTime: 5 * 60_000
  });

  if (loading && !snapshot) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12" aria-busy="true">
        <div className="h-72 animate-pulse rounded-3xl bg-[var(--bg-surface)] md:col-span-7" />
        <div className="h-72 animate-pulse rounded-3xl bg-[var(--bg-dark-card)]/20 md:col-span-5" />
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--bg-surface)] md:col-span-4" />
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--bg-surface)] md:col-span-4" />
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--bg-surface)] md:col-span-4" />
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div
        role="alert"
        className="rounded-3xl border border-[#FF785B]/40 bg-[var(--bg-surface)] p-8 text-center"
      >
        <AlertCircle className="mx-auto h-9 w-9 text-[#FF785B]" />
        <h2 className="mt-3 font-display text-2xl font-bold">
          Environmental data temporarily unavailable
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D5FA52] px-5 py-2.5 text-sm font-semibold text-[#111518]"
        >
          Retry live fetch
        </button>
      </div>
    );
  }

  if (!snapshot) return null;

  const { location, weather, forecast, airQuality } = snapshot;
  const tempUnit = preferences.temperatureUnit;
  const windUnit = preferences.windSpeedUnit;

  return (
    <div className="space-y-6">
      {/* Location Permission / Status Callout when denied or manual */}
      {(locationState === 'denied' || locationState === 'unavailable') && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FF785B]/35 bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Navigation className="mt-0.5 h-5 w-5 shrink-0 text-[#FF785B]" />
            <div>
              <p className="text-sm font-semibold">
                {locationState === 'denied'
                  ? 'Browser location access is denied'
                  : 'GPS hardware is unavailable'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                ATMOS continues seamlessly with manual city search and saved monitoring locations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onEnableLocation}
            className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold hover:border-[var(--border-strong)]"
          >
            Try GPS Again
          </button>
        </div>
      )}

      {/* Primary Bento Row: Weather Hero Card + Air Intelligence Panel */}
      <section aria-label="Current Atmosphere and Air Quality" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Main Weather Panel */}
        <div className="flex flex-col justify-between rounded-[24px] border border-[var(--border-hairline)] bg-[#151B20] p-6 text-[#F4F5EF] sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#A4AEA9]">
                <span>ATMOSPHERE / 01</span>
                <span>·</span>
                <span>{formatCoordinates(location.lat, location.lon)}</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {location.name}
                {location.country ? (
                  <span className="text-lg font-normal text-[#A4AEA9]">
                    , {location.country}
                  </span>
                ) : null}
              </h2>
            </div>
            <LocationStatusBadge />
          </div>

          <div className="my-8 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="font-display text-7xl leading-none font-bold tracking-tighter tabular-nums sm:text-8xl">
                {formatTemperature(weather.temperatureC, tempUnit)}
              </p>
              <p className="mt-3 text-lg font-medium text-[#D5FA52]">
                {weather.conditionLabel}
                <span className="ml-2 text-sm font-normal text-[#A4AEA9] capitalize">
                  — {weather.conditionDescription}
                </span>
              </p>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-xs">
              <div className="flex items-center justify-between gap-6">
                <span className="text-[#A4AEA9]">Feels like</span>
                <span className="font-semibold tabular-nums">
                  {formatTemperature(weather.feelsLikeC, tempUnit)}
                </span>
              </div>
              {typeof weather.highTempC === 'number' && typeof weather.lowTempC === 'number' && (
                <div className="flex items-center justify-between gap-6">
                  <span className="text-[#A4AEA9]">High / Low</span>
                  <span className="font-semibold tabular-nums">
                    {formatTemperature(weather.highTempC, tempUnit)} /{' '}
                    {formatTemperature(weather.lowTempC, tempUnit)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-6">
                <span className="text-[#A4AEA9]">Observed</span>
                <span>
                  {new Date(weather.observedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-[#A4AEA9]">
            <span>{weather.providerAttribution}</span>
            <Link
              to="/forecast"
              className="inline-flex items-center gap-1 font-medium text-[#D5FA52] hover:underline"
            >
              <span>Inspect 48h & 7-day forecast</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Air Intelligence Panel */}
        <div className="flex flex-col justify-between rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
              AIR INTELLIGENCE / 02
            </span>
            <Link
              to="/air-quality"
              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--text-primary)] underline-offset-4 hover:underline"
            >
              Full breakdown
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="my-4">
            <AqiSemicircleGauge
              aqiValue={airQuality.aqiValue}
              standard={airQuality.standard}
              standardLabel={airQuality.standardLabel}
              scaleRangeLabel={airQuality.scaleRangeLabel}
              categoryLevel={airQuality.categoryLevel}
              categoryLabel={airQuality.categoryLabel}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/65 p-3">
            {airQuality.pollutants.slice(0, 6).map((p) => (
              <div key={p.code} className="px-1 py-1">
                <p className="font-mono text-[10px] text-[var(--text-muted)]">{p.label}</p>
                <p className="font-display text-sm font-bold tabular-nums">
                  {p.value !== null ? p.value.toFixed(p.code === 'co' ? 2 : 1) : '—'}
                  <span className="ml-0.5 font-mono text-[9px] font-normal text-[var(--text-muted)]">
                    {p.unit}
                  </span>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 text-xs text-[var(--text-muted)]">
            <p>
              Dominant pollutant:{' '}
              <strong className="text-[var(--text-primary)]">
                {airQuality.dominantPollutant ?? 'Not isolated'}
              </strong>{' '}
              · Updated{' '}
              {new Date(airQuality.observedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </p>
            <p className="text-[11px] opacity-85">{airQuality.spatialPrecisionNote}</p>
          </div>
        </div>
      </section>

      {/* Supporting Telemetry Bento Grid */}
      <section aria-label="Atmospheric Telemetry" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Wind</span>
            <Wind className="h-4 w-4 text-[#718398]" />
          </div>
          <WindCompass
            directionDeg={weather.windDirectionDeg}
            speedText={formatWindSpeed(weather.windSpeedMs, windUnit)}
          />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Humidity</span>
            <Droplets className="h-4 w-4 text-[#91B6E5]" />
          </div>
          <HumidityVessel
            humidity={weather.humidityPercent}
            dewPointText={
              typeof weather.dewPointC === 'number'
                ? formatTemperature(weather.dewPointC, tempUnit)
                : undefined
            }
          />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Rain Outlook</span>
            <Umbrella className="h-4 w-4 text-[#91B6E5]" />
          </div>
          <RainTimelineMini hourly={forecast.hourly} />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">UV Exposure</span>
            <Sparkles className="h-4 w-4 text-[#D5FA52]" />
          </div>
          <UvExposureScale uvIndex={weather.uvIndex} />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Pressure</span>
            <Gauge className="h-4 w-4 text-[#718398]" />
          </div>
          <PressureSpark pressureHpa={weather.pressureHpa} hourly={forecast.hourly} />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Solar Cycle</span>
            <Sunrise className="h-4 w-4 text-[#E7B94B]" />
          </div>
          <SolarArcGauge sunrise={weather.sunrise} sunset={weather.sunset} />
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:col-span-2">
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wider">Visibility & Cloud Cover</span>
            <Eye className="h-4 w-4 text-[#718398]" />
          </div>
          <div className="flex flex-wrap items-baseline gap-6">
            <div>
              <p className="font-display text-2xl font-bold tabular-nums">
                {typeof weather.visibilityMeters === 'number'
                  ? `${(weather.visibilityMeters / 1000).toFixed(1)} km`
                  : '—'}
              </p>
              <p className="font-mono text-xs text-[var(--text-muted)]">Horizontal visibility</p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold tabular-nums">
                {typeof weather.cloudCoverPercent === 'number'
                  ? `${weather.cloudCoverPercent}%`
                  : '—'}
              </p>
              <p className="font-mono text-xs text-[var(--text-muted)]">Cloud fraction</p>
            </div>
            <Link
              to="/explore"
              className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#D5FA52] px-4 py-2 text-xs font-semibold text-[#111518]"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Open Live Map</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Daily Briefing + Activity Suitability */}
      {recQuery.data && (
        <section
          aria-label="Environmental Briefing and Activity Suitability"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* Daily Environmental Briefing */}
          <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-7 lg:col-span-6">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
                DAILY BRIEFING / 03
              </span>
              {recQuery.data.briefing.recommendedOutdoorWindow && (
                <span className="rounded-full bg-[#D5FA52] px-3 py-1 font-mono text-[11px] font-semibold text-[#111518]">
                  Best window: {recQuery.data.briefing.recommendedOutdoorWindow}
                </span>
              )}
            </div>

            <h3 className="mt-3 font-display text-xl font-bold">
              {recQuery.data.briefing.headline}
            </h3>
            <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
              {recQuery.data.briefing.currentConditionsSummary}{' '}
              {recQuery.data.briefing.expectedWeatherChanges}
            </p>
            <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
              {recQuery.data.briefing.airQualityOutlook}
            </p>

            <div className="mt-4 space-y-2">
              {recQuery.data.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/60 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{rec.title}</p>
                    <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                      {rec.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">
                    {rec.advice}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)] opacity-80">
                    Basis: {rec.basis}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-4 font-mono text-[10px] text-[var(--text-muted)]">
              {recQuery.data.briefing.disclaimer}
            </p>
          </div>

          {/* Activity Suitability Engine */}
          <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-7 lg:col-span-6">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
                ACTIVITY SUITABILITY
              </span>
              <Activity className="h-4 w-4 text-[#718398]" />
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Weighted comfort scoring across AQI, precipitation, thermal load, wind, humidity, and UV.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recQuery.data.activities.map((act) => {
                const score = act.score ?? 0;
                const tone =
                  score >= 75
                    ? 'bg-[#D5FA52] text-[#111518]'
                    : score >= 50
                      ? 'bg-[#91B6E5]/25 text-[var(--text-primary)]'
                      : 'bg-[#FF785B]/20 text-[#FF785B]';
                return (
                  <div
                    key={act.activity}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/55 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold">{act.label}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${tone}`}
                      >
                        {act.score ?? '—'}/100 · {act.rating}
                      </span>
                    </div>

                    {act.overriddenBySevereCondition && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#FF785B]">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>{act.overrideReason}</span>
                      </div>
                    )}

                    <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--text-muted)]">
                      {act.factors.slice(0, 3).map((f) => (
                        <li key={f.label} className="flex items-center justify-between gap-2">
                          <span>{f.label}</span>
                          <span className="font-mono text-[10px] truncate">{f.detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 font-mono text-[10px] text-[var(--text-muted)]">
              {recQuery.data.activities[0]?.disclaimer}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
