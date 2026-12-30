import type { EnvironmentalSnapshot, ResolvedLocation } from '@atmos/shared';
import { LocationSearchBar } from '../components/LocationSearchBar';
import { DashboardBento } from '../features/DashboardBento';

interface Props {
  snapshot: EnvironmentalSnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectLocation: (loc: ResolvedLocation) => void;
  onRequestGps: () => void;
}

export function DashboardPage({
  snapshot,
  loading,
  error,
  onRetry,
  onSelectLocation,
  onRequestGps
}: Props) {
  return (
    <div className="space-y-6 pb-24 lg:pb-14">
      <div className="flex flex-col justify-between gap-4 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 md:flex-row md:items-center">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
            ENVIRONMENTAL COMMAND
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Live Atmospheric Telemetry
          </h1>
        </div>
        <div className="w-full md:max-w-md">
          <LocationSearchBar
            onSelectLocation={onSelectLocation}
            onRequestGps={onRequestGps}
          />
        </div>
      </div>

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
