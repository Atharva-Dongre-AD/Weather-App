import { AlertTriangle, Clock, LocateFixed, MapPin, ShieldOff, WifiOff } from 'lucide-react';
import type { LocationTrackingState } from '@atmos/shared';
import { useAtmosStore } from '../stores/atmosStore';

const STATE_META: Record<
  LocationTrackingState,
  { label: string; tone: 'citron' | 'blue' | 'coral' | 'neutral'; icon: typeof LocateFixed }
> = {
  detecting: { label: 'Detecting location', tone: 'blue', icon: LocateFixed },
  live: { label: 'Live GPS active', tone: 'citron', icon: LocateFixed },
  last_known: { label: 'Last known location', tone: 'neutral', icon: Clock },
  manual: { label: 'Manual location', tone: 'neutral', icon: MapPin },
  denied: { label: 'Location permission denied', tone: 'coral', icon: ShieldOff },
  unavailable: { label: 'GPS unavailable', tone: 'coral', icon: AlertTriangle },
  low_accuracy: { label: 'Low-accuracy GPS fix', tone: 'coral', icon: AlertTriangle },
  outdated: { label: 'Location data outdated', tone: 'coral', icon: Clock }
};

export function LocationStatusBadge() {
  const locationState = useAtmosStore((s) => s.locationState);
  const isOffline = useAtmosStore((s) => s.isOffline);
  const isCachedFallback = useAtmosStore((s) => s.isCachedFallback);
  const cachedSavedAt = useAtmosStore((s) => s.cachedSavedAt);

  const meta = STATE_META[locationState];
  const Icon = meta.icon;

  const badgeColors =
    meta.tone === 'citron'
      ? 'bg-[#D5FA52] text-[#111518] border-transparent'
      : meta.tone === 'coral'
        ? 'bg-[#FF785B]/15 text-[#FF785B] border-[#FF785B]/35'
        : meta.tone === 'blue'
          ? 'bg-[#91B6E5]/20 text-[var(--text-primary)] border-[#91B6E5]/40'
          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium tracking-tight ${badgeColors}`}
      >
        <Icon className={`h-3.5 w-3.5 ${locationState === 'live' ? 'animate-pulse' : ''}`} />
        <span>{meta.label}</span>
      </span>

      {(isOffline || isCachedFallback) && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF785B]/40 bg-[#FF785B]/12 px-3 py-1 font-mono text-[11px] text-[#FF785B]">
          <WifiOff className="h-3.5 w-3.5" />
          <span>
            Cached data
            {cachedSavedAt
              ? ` · ${new Date(cachedSavedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })}`
              : ''}
          </span>
        </span>
      )}
    </div>
  );
}
