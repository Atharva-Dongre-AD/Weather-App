import type { AqiCategoryLevel, AqiStandard, HourlyForecastPoint } from '@atmos/shared';

interface AqiGaugeProps {
  aqiValue: number | null;
  standard: AqiStandard;
  standardLabel: string;
  scaleRangeLabel: string;
  categoryLevel: AqiCategoryLevel;
  categoryLabel: string;
}

function getAqiVisualColor(level: AqiCategoryLevel): {
  stroke: string;
  badgeBg: string;
  badgeText: string;
} {
  switch (level) {
    case 'good':
      return { stroke: '#D5FA52', badgeBg: '#D5FA52', badgeText: '#111518' };
    case 'satisfactory':
      return { stroke: '#9FD356', badgeBg: '#788D5C', badgeText: '#F9F9F5' };
    case 'moderate':
      return { stroke: '#E7B94B', badgeBg: '#E7B94B', badgeText: '#111518' };
    case 'unhealthy_sensitive':
    case 'poor':
      return { stroke: '#FF785B', badgeBg: '#FF785B', badgeText: '#111518' };
    case 'unhealthy':
    case 'very_poor':
      return { stroke: '#E85342', badgeBg: '#E85342', badgeText: '#F9F9F5' };
    case 'very_unhealthy':
    case 'severe':
    case 'hazardous':
      return { stroke: '#B9314F', badgeBg: '#B9314F', badgeText: '#F9F9F5' };
    default:
      return { stroke: '#718398', badgeBg: '#718398', badgeText: '#F9F9F5' };
  }
}

export function AqiSemicircleGauge({
  aqiValue,
  standard,
  standardLabel,
  scaleRangeLabel,
  categoryLevel,
  categoryLabel
}: AqiGaugeProps) {
  const maxVal = standard === 'OWM_INDEX_1_5' ? 5 : 500;
  const clamped = aqiValue === null ? 0 : Math.max(0, Math.min(maxVal, aqiValue));
  const ratio = clamped / maxVal;

  const r = 82;
  const cx = 104;
  const cy = 96;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - ratio);
  const colors = getAqiVisualColor(categoryLevel);

  const segments = [
    { color: '#D5FA52', label: 'Good' },
    { color: '#788D5C', label: 'Fair' },
    { color: '#E7B94B', label: 'Mod' },
    { color: '#FF785B', label: 'Poor' },
    { color: '#B9314F', label: 'Severe' }
  ];

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 208 118"
        className="w-full max-w-[240px]"
        role="img"
        aria-label={`Air Quality Gauge: ${aqiValue ?? 'Unavailable'} ${standardLabel}, ${categoryLabel}`}
      >
        {/* Background track */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Active fill arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={colors.stroke}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <text
          x={cx}
          y={cy - 18}
          textAnchor="middle"
          className="fill-current font-display text-[38px] font-bold tabular-nums"
        >
          {aqiValue !== null ? aqiValue : '—'}
        </text>
        <text
          x={cx}
          y={cy + 2}
          textAnchor="middle"
          className="fill-current font-mono text-[10px] opacity-65"
        >
          {standardLabel} ({scaleRangeLabel})
        </text>
        <text x={cx - r} y={cy + 16} textAnchor="middle" className="fill-current font-mono text-[9px] opacity-55">
          0
        </text>
        <text x={cx + r} y={cy + 16} textAnchor="middle" className="fill-current font-mono text-[9px] opacity-55">
          {maxVal}
        </text>
      </svg>

      {/* Non-color + color category pill & segmented reference */}
      <div className="mt-1 flex flex-col items-center gap-2 w-full">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-tight"
          style={{ backgroundColor: colors.badgeBg, color: colors.badgeText }}
        >
          <span>{categoryLabel}</span>
        </span>
        <div className="grid w-full max-w-[220px] grid-cols-5 gap-1" aria-hidden="true">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className="h-1.5 rounded-full"
              style={{ backgroundColor: seg.color, opacity: 0.75 }}
              title={seg.label}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function WindCompass({
  directionDeg = 0,
  speedText
}: {
  directionDeg?: number;
  speedText: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-display text-2xl font-bold tabular-nums">{speedText}</p>
        <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
          Bearing {Math.round(directionDeg)}°
        </p>
      </div>
      <svg viewBox="0 0 68 68" className="h-16 w-16 shrink-0" aria-hidden="true">
        <circle cx="34" cy="34" r="30" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" fill="none" />
        <text x="34" y="11" textAnchor="middle" className="fill-current font-mono text-[7px] opacity-60">N</text>
        <text x="58" y="36" textAnchor="middle" className="fill-current font-mono text-[7px] opacity-60">E</text>
        <text x="34" y="62" textAnchor="middle" className="fill-current font-mono text-[7px] opacity-60">S</text>
        <text x="10" y="36" textAnchor="middle" className="fill-current font-mono text-[7px] opacity-60">W</text>
        <g
          transform={`rotate(${directionDeg} 34 34)`}
          style={{ transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
          <polygon points="34,14 38.5,34 34,30 29.5,34" fill="#D5FA52" stroke="#111518" strokeWidth="1" />
          <polygon points="34,54 37.5,34 34,38 30.5,34" fill="#718398" opacity="0.6" />
        </g>
      </svg>
    </div>
  );
}

export function HumidityVessel({
  humidity,
  dewPointText
}: {
  humidity: number;
  dewPointText?: string;
}) {
  const pct = Math.max(0, Math.min(100, humidity));
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-display text-2xl font-bold tabular-nums">{pct}%</p>
        <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
          {dewPointText ? `Dew point ${dewPointText}` : 'Relative moisture'}
        </p>
      </div>
      <div
        className="relative h-14 w-10 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-black/5 dark:bg-white/5"
        aria-hidden="true"
      >
        <div
          className="absolute inset-x-0 bottom-0 bg-[#91B6E5] transition-all duration-500"
          style={{ height: `${pct}%`, opacity: 0.78 }}
        />
        <div className="absolute inset-x-1 top-1/2 h-px bg-current opacity-15" />
      </div>
    </div>
  );
}

export function UvExposureScale({ uvIndex }: { uvIndex?: number }) {
  const val = typeof uvIndex === 'number' ? uvIndex : 0;
  const segments = 11;
  const activeCount = Math.min(segments, Math.round(val));
  const label =
    val >= 11 ? 'Extreme' : val >= 8 ? 'Very High' : val >= 6 ? 'High' : val >= 3 ? 'Moderate' : 'Low';

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-bold tabular-nums">
          {typeof uvIndex === 'number' ? uvIndex.toFixed(1) : '—'}
        </p>
        <span className="font-mono text-xs text-[var(--text-muted)]">{label}</span>
      </div>
      <div className="mt-3 grid grid-cols-11 gap-1" aria-hidden="true">
        {Array.from({ length: segments }).map((_, idx) => {
          const filled = idx < activeCount;
          const color =
            idx >= 8 ? '#FF785B' : idx >= 5 ? '#E7B94B' : '#D5FA52';
          return (
            <div
              key={idx}
              className="h-2.5 rounded-sm transition-colors"
              style={{
                backgroundColor: filled ? color : 'currentColor',
                opacity: filled ? 1 : 0.12
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function RainTimelineMini({ hourly }: { hourly: HourlyForecastPoint[] }) {
  const slice = hourly.slice(0, 6);
  const maxProb = slice.length
    ? Math.max(...slice.map((h) => h.precipitationProbability ?? 0))
    : 0;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-bold tabular-nums">{maxProb}%</p>
        <span className="font-mono text-xs text-[var(--text-muted)]">Next 6h peak</span>
      </div>
      <div className="mt-3 flex h-10 items-end gap-1.5" aria-hidden="true">
        {slice.map((h, i) => {
          const p = h.precipitationProbability ?? 0;
          return (
            <div key={i} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
              <div
                className="w-full rounded-t-sm bg-[#91B6E5] transition-all"
                style={{ height: `${Math.max(12, p)}%`, opacity: p > 40 ? 0.95 : 0.4 }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PressureSpark({
  pressureHpa,
  hourly
}: {
  pressureHpa?: number;
  hourly: HourlyForecastPoint[];
}) {
  const pts = hourly
    .slice(0, 12)
    .map((h) => h.pressureHpa)
    .filter((v): v is number => typeof v === 'number');

  const min = pts.length ? Math.min(...pts) : 990;
  const max = pts.length ? Math.max(...pts) : 1030;
  const span = Math.max(4, max - min);

  const pathD = pts
    .map((val, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * 120;
      const y = 26 - ((val - min) / span) * 20;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-bold tabular-nums">
          {typeof pressureHpa === 'number' ? `${Math.round(pressureHpa)}` : '—'}
          <span className="ml-1 font-mono text-xs font-normal text-[var(--text-muted)]">hPa</span>
        </p>
      </div>
      {pathD && (
        <svg viewBox="0 0 120 30" className="mt-2.5 h-8 w-full" aria-hidden="true">
          <path d={pathD} fill="none" stroke="#718398" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

export function SolarArcGauge({ sunrise, sunset }: { sunrise?: string; sunset?: string }) {
  const srMs = sunrise ? Date.parse(sunrise) : NaN;
  const ssMs = sunset ? Date.parse(sunset) : NaN;
  const nowMs = Date.now();

  let progress = 0.5;
  if (!Number.isNaN(srMs) && !Number.isNaN(ssMs) && ssMs > srMs) {
    progress = Math.max(0, Math.min(1, (nowMs - srMs) / (ssMs - srMs)));
  }

  const angle = Math.PI * (1 - progress);
  const sunX = 70 + Math.cos(angle) * 52;
  const sunY = 58 - Math.sin(angle) * 44;

  const fmt = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? '—'
      : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div>
      <svg viewBox="0 0 140 68" className="h-16 w-full" aria-hidden="true">
        <path
          d="M 18 58 A 52 44 0 0 1 122 58"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <line x1="10" y1="58" x2="130" y2="58" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1" />
        <circle cx={sunX} cy={sunY} r="5.5" fill="#D5FA52" stroke="#111518" strokeWidth="1.5" />
      </svg>
      <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
        <span>Rise {fmt(sunrise)}</span>
        <span>Set {fmt(sunset)}</span>
      </div>
    </div>
  );
}
