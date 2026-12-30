import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  BookmarkPlus,
  CloudRain,
  Crosshair,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Wind
} from 'lucide-react';
import type { EnvironmentalSnapshot, ResolvedLocation } from '@atmos/shared';
import { LocationSearchBar } from '../components/LocationSearchBar';
import { atmosApi } from '../services/apiClient';
import { formatTemperature, useAtmosStore } from '../stores/atmosStore';

interface Props {
  snapshot: EnvironmentalSnapshot | null;
  onSelectLocation: (loc: ResolvedLocation) => void;
  onRequestGps: () => void;
}

interface GridPoint {
  id: string;
  lat: number;
  lon: number;
  temperatureC: number;
  conditionLabel: string;
  aqiValue: number | null;
  aqiCategory: string;
  standard: string;
  observedAt: string;
}

const FALLBACK_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors'
    }
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      paint: {
        'raster-saturation': -0.75,
        'raster-contrast': 0.1
      }
    }
  ]
};

export function ExploreMapPage({ snapshot, onSelectLocation, onRequestGps }: Props) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const gridMarkersRef = useRef<maplibregl.Marker[]>([]);
  const activeMarkerRef = useRef<maplibregl.Marker | null>(null);
  const savedMarkersRef = useRef<maplibregl.Marker[]>([]);

  const preferences = useAtmosStore((s) => s.preferences);
  const setPreferences = useAtmosStore((s) => s.setPreferences);
  const lastGpsFix = useAtmosStore((s) => s.lastGpsFix);

  const initialLat = snapshot?.location.lat ?? 18.5204;
  const initialLon = snapshot?.location.lon ?? 73.8567;

  const [inspectedSnap, setInspectedSnap] = useState<EnvironmentalSnapshot | null>(snapshot);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [showRadar, setShowRadar] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [radarFrameTime, setRadarFrameTime] = useState<string | null>(null);
  const [gridPoints, setGridPoints] = useState<GridPoint[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);

  const inspectDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchAtCoordinate = useCallback(
    (lat: number, lon: number) => {
      if (inspectDebounceRef.current) clearTimeout(inspectDebounceRef.current);
      inspectDebounceRef.current = setTimeout(async () => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setInspectLoading(true);
        try {
          const [snapRes, gridRes] = await Promise.all([
            atmosApi.getSnapshot(
              { lat, lon, aqiStandard: preferences.aqiStandard },
              controller.signal
            ),
            atmosApi.getMapGrid(lat, lon, preferences.aqiStandard, controller.signal)
          ]);
          setInspectedSnap(snapRes);
          setGridPoints(gridRes.points);
        } catch (err) {
          if ((err as Error).name !== 'AbortError') {
            // keep existing inspectedSnap cleanly
          }
        } finally {
          setInspectLoading(false);
        }
      }, 450);
    },
    [preferences.aqiStandard]
  );

  // Initialize MapLibre map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: 'https://tiles.openfreemap.org/styles/positron',
        center: [initialLon, initialLat],
        zoom: 10,
        attributionControl: false
      });
    } catch {
      setMapError('WebGL map renderer could not be initialized in this browser.');
      return;
    }

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    map.on('error', () => {
      // Fall back to OSM raster style if vector tiles cannot load
      try {
        if (map.getStyle()?.name !== 'osm-fallback') {
          map.setStyle({ ...FALLBACK_RASTER_STYLE, name: 'osm-fallback' });
        }
      } catch {
        // ignore style fallback error
      }
    });

    map.on('load', async () => {
      // Load RainViewer precipitation radar frame if reachable
      try {
        const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
        if (res.ok) {
          const json = (await res.json()) as {
            host?: string;
            radar?: { past?: Array<{ time: number; path: string }> };
          };
          const frames = json.radar?.past;
          if (frames?.length && json.host) {
            const latest = frames[frames.length - 1];
            setRadarFrameTime(new Date(latest.time * 1000).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            }));
            if (!map.getSource('rainviewer-radar')) {
              map.addSource('rainviewer-radar', {
                type: 'raster',
                tiles: [`${json.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`],
                tileSize: 256,
                attribution: 'Radar: RainViewer'
              });
              map.addLayer({
                id: 'rainviewer-layer',
                type: 'raster',
                source: 'rainviewer-radar',
                paint: { 'raster-opacity': 0.55 }
              });
            }
          }
        }
      } catch {
        // RainViewer optional
      }

      fetchAtCoordinate(initialLat, initialLon);
    });

    map.on('click', (e) => {
      const { lng, lat } = e.lngLat;
      fetchAtCoordinate(lat, lng);
    });

    mapRef.current = map;
    return () => {
      if (inspectDebounceRef.current) clearTimeout(inspectDebounceRef.current);
      abortRef.current?.abort();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Toggle radar layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer('rainviewer-layer')) {
      map.setLayoutProperty('rainviewer-layer', 'visibility', showRadar ? 'visible' : 'none');
    }
  }, [showRadar]);

  // Render active location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !inspectedSnap) return;

    activeMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.className =
      'h-5 w-5 rounded-full border-2 border-[#111518] bg-[#D5FA52] shadow-lg';
    activeMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([inspectedSnap.location.lon, inspectedSnap.location.lat])
      .addTo(map);
  }, [inspectedSnap]);

  // Render discrete modelled grid markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    gridMarkersRef.current.forEach((m) => m.remove());
    gridMarkersRef.current = [];

    if (!showGrid) return;

    for (const pt of gridPoints) {
      const el = document.createElement('button');
      el.type = 'button';
      const highAqi = typeof pt.aqiValue === 'number' && pt.aqiValue > 150;
      el.className = `rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold shadow-md transition-transform hover:scale-110 ${
        highAqi
          ? 'border-[#111518] bg-[#FF785B] text-[#111518]'
          : 'border-white/20 bg-[#151B20]/90 text-[#F4F5EF]'
      }`;
      el.textContent = pt.aqiValue !== null ? `${pt.aqiValue} AQI` : `${Math.round(pt.temperatureC)}°`;
      el.title = `${pt.conditionLabel} · ${pt.aqiCategory}`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        fetchAtCoordinate(pt.lat, pt.lon);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pt.lon, pt.lat])
        .addTo(map);
      gridMarkersRef.current.push(marker);
    }
  }, [gridPoints, showGrid, fetchAtCoordinate]);

  // Render saved location pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    savedMarkersRef.current.forEach((m) => m.remove());
    savedMarkersRef.current = [];

    for (const loc of preferences.savedLocations) {
      const el = document.createElement('div');
      el.className =
        'rounded-full bg-[#718398] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F9F9F5] shadow';
      el.textContent = loc.label;
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([loc.lon, loc.lat])
        .addTo(map);
      savedMarkersRef.current.push(marker);
    }
  }, [preferences.savedLocations]);

  const flyToLocation = (loc: ResolvedLocation) => {
    onSelectLocation(loc);
    mapRef.current?.flyTo({ center: [loc.lon, loc.lat], zoom: 11, duration: 900 });
    fetchAtCoordinate(loc.lat, loc.lon);
  };

  const recenterToGps = () => {
    onRequestGps();
    if (lastGpsFix) {
      mapRef.current?.flyTo({
        center: [lastGpsFix.lon, lastGpsFix.lat],
        zoom: 12,
        duration: 800
      });
      fetchAtCoordinate(lastGpsFix.lat, lastGpsFix.lon);
    }
  };

  const saveInspectedAsPlace = async () => {
    if (!inspectedSnap) return;
    const entry = {
      id: `${Date.now()}`,
      label: 'Custom' as const,
      name: inspectedSnap.location.name,
      lat: inspectedSnap.location.lat,
      lon: inspectedSnap.location.lon,
      country: inspectedSnap.location.country,
      region: inspectedSnap.location.region,
      createdAt: new Date().toISOString()
    };
    const nextSaved = [...preferences.savedLocations.slice(0, 9), entry];
    const nextPrefs = { ...preferences, savedLocations: nextSaved };
    setPreferences(nextPrefs);
    try {
      await atmosApi.updatePreferences({ savedLocations: nextSaved });
    } catch {
      // keep locally
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-12">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 md:flex-row md:items-center">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
            ENVIRONMENTAL MAP / 04
          </span>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">
            Explore Spatial Conditions
          </h1>
        </div>
        <div className="w-full md:max-w-md">
          <LocationSearchBar
            onSelectLocation={flyToLocation}
            onRequestGps={recenterToGps}
            compact
          />
        </div>
      </div>

      {/* Map + Details Drawer Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative h-[460px] overflow-hidden rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-hero-stage)] sm:h-[580px] lg:col-span-8">
          {mapError ? (
            <div className="flex h-full items-center justify-center p-6 text-center">
              <p className="text-sm text-[var(--text-muted)]">{mapError}</p>
            </div>
          ) : (
            <div ref={mapContainerRef} className="h-full w-full" />
          )}

          {/* Layer Toggles Top-Left */}
          <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowRadar((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] font-semibold shadow-sm backdrop-blur-md ${
                showRadar
                  ? 'border-[#111518] bg-[#D5FA52] text-[#111518]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 text-[var(--text-primary)]'
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" />
              <span>Radar{radarFrameTime ? ` · ${radarFrameTime}` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] font-semibold shadow-sm backdrop-blur-md ${
                showGrid
                  ? 'border-transparent bg-[#151B20] text-[#F4F5EF]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>AQI Grid Points</span>
            </button>
          </div>

          {/* Map Zoom & Recenter Controls Right */}
          <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Zoom in map"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Zoom out map"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={recenterToGps}
              aria-label="Recenter map to GPS location"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#111518]/15 bg-[#D5FA52] text-[#111518] shadow"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Location Details Drawer */}
        <aside
          aria-label="Selected map location details"
          className="flex flex-col justify-between rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-4"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
                INSPECTED POINT
              </span>
              {inspectLoading && (
                <span className="font-mono text-[11px] text-[#718398]">Updating...</span>
              )}
            </div>

            {inspectedSnap ? (
              <div className="mt-4 space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">
                    {inspectedSnap.location.name}
                  </h2>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    {inspectedSnap.location.lat.toFixed(4)}, {inspectedSnap.location.lon.toFixed(4)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#151B20] p-4 text-[#F4F5EF]">
                    <p className="font-mono text-[10px] uppercase text-[#A4AEA9]">Weather</p>
                    <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                      {formatTemperature(
                        inspectedSnap.weather.temperatureC,
                        preferences.temperatureUnit
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#D5FA52]">
                      {inspectedSnap.weather.conditionLabel}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#D5FA52] p-4 text-[#111518]">
                    <p className="font-mono text-[10px] uppercase text-[#111518]/75">
                      {inspectedSnap.airQuality.standardLabel}
                    </p>
                    <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                      {inspectedSnap.airQuality.aqiValue ?? '—'}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold">
                      {inspectedSnap.airQuality.categoryLabel}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)]/55 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                      <Wind className="h-3.5 w-3.5" /> Dominant Pollutant
                    </span>
                    <span className="font-mono font-semibold">
                      {inspectedSnap.airQuality.dominantPollutant ?? 'N/A'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                      <MapPin className="h-3.5 w-3.5" /> GPS Accuracy
                    </span>
                    <span className="font-mono">
                      {lastGpsFix?.accuracy ? `±${Math.round(lastGpsFix.accuracy)} m` : 'Map pin'}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Click anywhere on the map to sample atmospheric conditions. Discreet grid points display modelled Open-Meteo / CAMS readings rather than interpolated street heatmaps.
                </p>
              </div>
            ) : (
              <p className="mt-6 text-sm text-[var(--text-muted)]">
                Click any location on the map to inspect environmental data.
              </p>
            )}
          </div>

          {inspectedSnap && (
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onSelectLocation(inspectedSnap.location)}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#111518] px-4 text-xs font-semibold text-[#F9F9F5] dark:bg-[#F4F5EF] dark:text-[#111518]"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Set as Active Dashboard Location</span>
              </button>
              <button
                type="button"
                onClick={saveInspectedAsPlace}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save to Monitored Places</span>
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
