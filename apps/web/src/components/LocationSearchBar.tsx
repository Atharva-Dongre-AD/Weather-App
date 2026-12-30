import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import type { ResolvedLocation } from '@atmos/shared';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

interface Props {
  onSelectLocation: (loc: ResolvedLocation) => void;
  onRequestGps: () => void;
  compact?: boolean;
}

export function LocationSearchBar({ onSelectLocation, onRequestGps, compact = false }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ResolvedLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const locationState = useAtmosStore((s) => s.locationState);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await atmosApi.searchLocations(trimmed, controller.signal);
        setResults(list);
        setOpen(true);
        if (list.length === 0) {
          setError(`No locations matched "${trimmed}".`);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Location search unavailable right now.');
        }
      } finally {
        setLoading(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError('Enter a city or locality name.');
      return;
    }
    if (results.length > 0) {
      onSelectLocation(results[0]);
      setOpen(false);
      setQuery('');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await atmosApi.searchLocations(trimmed);
      if (list.length > 0) {
        onSelectLocation(list[0]);
        setOpen(false);
        setQuery('');
      } else {
        setError(`Could not find "${trimmed}". Try another city.`);
      }
    } catch {
      setError('Unable to reach location service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Search city or location"
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            placeholder="Search city, district, or area..."
            aria-label="City or location name"
            className={`w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-9 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-strong)] focus:outline-none ${
              compact ? 'h-10' : 'h-11'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setError(null);
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="submit"
          aria-label="Search location"
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--text-primary)] px-4 font-medium text-[var(--bg-surface)] transition-transform active:scale-96 ${
            compact ? 'h-10 text-xs' : 'h-11 text-sm'
          }`}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
        </button>

        <button
          type="button"
          onClick={onRequestGps}
          title="Use current GPS location"
          aria-label="Enable or refresh live GPS location"
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[#D5FA52] px-3.5 font-medium text-[#111518] transition-transform hover:brightness-95 active:scale-96 ${
            compact ? 'h-10 text-xs' : 'h-11 text-sm'
          }`}
        >
          <Navigation
            className={`h-4 w-4 ${locationState === 'detecting' ? 'animate-pulse' : ''}`}
          />
          <span className="hidden sm:inline">GPS</span>
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-1.5 px-3 text-xs text-[#FF785B]">
          {error}
        </p>
      )}

      {open && results.length > 0 && (
        <ul
          role="listbox"
          aria-label="Matching locations"
          className="absolute z-40 mt-2 w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-floating)]"
        >
          {results.map((item, idx) => (
            <li key={`${item.lat}-${item.lon}-${idx}`}>
              <button
                type="button"
                onClick={() => {
                  onSelectLocation(item);
                  setOpen(false);
                  setQuery('');
                }}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="h-4 w-4 shrink-0 text-[#718398]" />
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {item.name}
                    {item.region ? `, ${item.region}` : ''}
                    {item.country ? `, ${item.country}` : ''}
                  </span>
                </span>
                <span className="ml-3 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                  {item.lat.toFixed(2)}, {item.lon.toFixed(2)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
