import { lazy, Suspense, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, LocateFixed, Sparkles } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { EnvironmentalSnapshot, ResolvedLocation } from '@atmos/shared';
import { LocationSearchBar } from '../components/LocationSearchBar';
import { LocationStatusBadge } from '../components/LocationStatusBadge';
import { DashboardBento } from '../features/DashboardBento';
import { useReducedMotion } from '../hooks/useTheme';
import { formatTemperature, useAtmosStore } from '../stores/atmosStore';
import { AtmosphericSphereFallback } from '../three/AtmosphericSphereFallback';

gsap.registerPlugin(ScrollTrigger);

const AtmosphericSphere = lazy(() =>
  import('../three/AtmosphericSphere').then((m) => ({ default: m.AtmosphericSphere }))
);

interface Props {
  snapshot: EnvironmentalSnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectLocation: (loc: ResolvedLocation) => void;
  onRequestGps: () => void;
}

export function LandingPage({
  snapshot,
  loading,
  error,
  onRetry,
  onSelectLocation,
  onRequestGps
}: Props) {
  const reducedMotion = useReducedMotion();
  const preferences = useAtmosStore((s) => s.preferences);
  const heroContainerRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !heroContainerRef.current) return;

    const ctx = gsap.context(() => {
      if (wordmarkRef.current) {
        gsap.from(wordmarkRef.current, {
          y: 26,
          opacity: 0,
          duration: 0.85,
          ease: 'power3.out'
        });
      }
      if (stageRef.current) {
        gsap.from(stageRef.current, {
          scale: 0.97,
          opacity: 0,
          duration: 0.95,
          delay: 0.1,
          ease: 'power3.out'
        });
      }
    }, heroContainerRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const tempDisplay = snapshot
    ? formatTemperature(snapshot.weather.temperatureC, preferences.temperatureUnit)
    : '—';
  const aqiDisplay =
    snapshot && snapshot.airQuality.aqiValue !== null
      ? `${snapshot.airQuality.aqiValue} AQI`
      : '— AQI';

  return (
    <div ref={heroContainerRef} className="space-y-10 pb-24 lg:pb-14">
      {/* Main Porcelain Hero Surface matching visual direction */}
      <section
        aria-label="ATMOS Atmospheric Intelligence Hero"
        className="rounded-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:rounded-[32px] sm:p-7 lg:p-10"
      >
        {/* Top Row: Location Search + Status */}
        <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <LocationStatusBadge />
          <div className="w-full md:max-w-md">
            <LocationSearchBar
              onSelectLocation={onSelectLocation}
              onRequestGps={onRequestGps}
              compact
            />
          </div>
        </div>

        {/* Massive ATMOS. Typography */}
        <h1
          ref={wordmarkRef}
          className="font-display text-center text-[clamp(4.4rem,17.5vw,13.5rem)] leading-[0.84] font-bold tracking-[-0.05em] text-[var(--text-primary)] uppercase select-none"
        >
          ATMOS.
        </h1>

        {/* Studio Hero Stage with Interactive 3D Atmospheric Sphere */}
        <div
          ref={stageRef}
          className="relative mt-4 h-[290px] w-full overflow-hidden rounded-[22px] bg-gradient-to-br from-[#C8CDD2] via-[#B4BBC1] to-[#98A2AC] sm:h-[380px] md:h-[440px] dark:from-[#1B2228] dark:via-[#151B20] dark:to-[#0F1418]"
        >
          {/* Subtle studio light beam */}
          <div
            className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/30 blur-3xl dark:bg-[#D5FA52]/10"
            aria-hidden="true"
          />

          <Suspense
            fallback={
              <AtmosphericSphereFallback
                conditionGroup={snapshot?.weather.conditionGroup}
                aqiValue={snapshot?.airQuality.aqiValue}
                isDay={snapshot?.weather.isDay}
              />
            }
          >
            <AtmosphericSphere
              conditionGroup={snapshot?.weather.conditionGroup}
              aqiValue={snapshot?.airQuality.aqiValue}
              isDay={snapshot?.weather.isDay}
              reducedMotion={reducedMotion}
            />
          </Suspense>

          {/* Bottom-left live telemetry pill */}
          <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-[#111518]/85 px-3.5 py-1.5 font-mono text-[11px] text-[#F9F9F5] backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-[#D5FA52]" />
            <span>
              {snapshot
                ? `${snapshot.location.name} · ${snapshot.weather.conditionLabel}`
                : 'Environmental telemetry ready'}
            </span>
          </div>
        </div>

        {/* Tagline + Primary Actions Row */}
        <div className="mt-6 flex flex-col justify-between gap-5 border-b border-[var(--border-hairline)] pb-6 md:flex-row md:items-end">
          <div>
            <p className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Know your atmosphere.
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)] sm:text-base">
              Environmental intelligence that moves with you — proactive AQI, rainfall, and OS push alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRequestGps}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#111518] px-5 py-2.5 text-sm font-semibold text-[#F9F9F5] transition-transform hover:opacity-90 active:scale-96 dark:bg-[#F4F5EF] dark:text-[#111518]"
            >
              <LocateFixed className="h-4 w-4 text-[#D5FA52] dark:text-[#111518]" />
              <span>Enable Live Location</span>
            </button>

            <Link
              to="/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D5FA52] px-5 py-2.5 text-sm font-semibold text-[#111518] transition-transform hover:brightness-95 active:scale-96"
            >
              <span>Explore Dashboard</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Asymmetrical Bento Teaser Row matching reference */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
          <Link
            to="/forecast"
            className="group flex flex-col justify-between rounded-[20px] bg-[#151B20] p-6 text-[#F4F5EF] transition-transform hover:-translate-y-0.5 md:col-span-6"
          >
            <div className="flex items-center justify-between font-mono text-[11px] tracking-wider text-[#A4AEA9]">
              <span>LOCAL TEMPERATURE / 01</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-4">
              <p className="font-display text-5xl font-bold tabular-nums sm:text-6xl">
                {tempDisplay}
              </p>
              <p className="text-sm text-[#A4AEA9]">
                {snapshot?.weather.conditionLabel ?? 'Fetching live conditions...'}
              </p>
            </div>
          </Link>

          <Link
            to="/air-quality"
            className="group flex flex-col justify-between rounded-[20px] bg-[#D5FA52] p-6 text-[#111518] transition-transform hover:-translate-y-0.5 md:col-span-6"
          >
            <div className="flex items-center justify-between font-mono text-[11px] tracking-wider text-[#111518]/75">
              <span>AIR INTELLIGENCE / 02</span>
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-4">
              <p className="font-display text-5xl font-bold tabular-nums sm:text-6xl">
                {aqiDisplay}
              </p>
              <p className="text-sm font-semibold">
                {snapshot?.airQuality.categoryLabel ?? 'Evaluating...'}
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Complete Environmental Dashboard directly integrated below */}
      <DashboardBento
        snapshot={snapshot}
        loading={loading}
        error={error}
        onRetry={onRetry}
        onEnableLocation={onRequestGps}
      />
    </div>
  );
}
