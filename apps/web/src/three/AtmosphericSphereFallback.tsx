import type { WeatherConditionGroup } from '@atmos/shared';

interface Props {
  conditionGroup?: WeatherConditionGroup;
  aqiValue?: number | null;
  isDay?: boolean;
}

export function AtmosphericSphereFallback({
  conditionGroup = 'partly_cloudy',
  aqiValue = 42,
  isDay = true
}: Props) {
  const isPoorAir = typeof aqiValue === 'number' && aqiValue > 150;
  const isRain =
    conditionGroup === 'rain' ||
    conditionGroup === 'heavy_rain' ||
    conditionGroup === 'drizzle' ||
    conditionGroup === 'thunderstorm';

  const coreColor = isPoorAir
    ? '#FF785B'
    : isRain
      ? '#91B6E5'
      : isDay
        ? '#D5FA52'
        : '#B5DB3D';

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 480 340"
        className="h-full w-full max-w-[520px]"
        fill="none"
      >
        <defs>
          <radialGradient id="atmosCoreGlow" cx="42%" cy="38%" r="58%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="35%" stopColor={coreColor} stopOpacity="0.95" />
            <stop offset="100%" stopColor={coreColor} stopOpacity="0.18" />
          </radialGradient>
          <linearGradient id="titaniumRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F9F9F5" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#718398" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#111518" stopOpacity="0.3" />
          </linearGradient>
        </defs>

        {/* Soft halo */}
        <circle cx="240" cy="170" r="110" fill={coreColor} opacity="0.14" />

        {/* Vertical outer orbital ring */}
        <circle
          cx="240"
          cy="170"
          r="118"
          stroke="url(#titaniumRing)"
          strokeWidth="12"
        />
        <circle
          cx="240"
          cy="170"
          r="102"
          stroke="#F9F9F5"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeDasharray="6 7"
        />

        {/* Tilted acrylic ring */}
        <ellipse
          cx="240"
          cy="176"
          rx="168"
          ry="34"
          transform="rotate(-8 240 176)"
          stroke="url(#titaniumRing)"
          strokeWidth="10"
        />
        <ellipse
          cx="240"
          cy="176"
          rx="168"
          ry="34"
          transform="rotate(-8 240 176)"
          stroke={coreColor}
          strokeOpacity="0.7"
          strokeWidth="1.5"
        />

        {/* Core glowing sphere */}
        <circle cx="240" cy="170" r="38" fill="url(#atmosCoreGlow)" />

        {/* Orbiting metallic nodes */}
        <circle cx="144" cy="170" r="13" fill="#718398" stroke="#F9F9F5" strokeWidth="1.5" />
        <circle cx="336" cy="158" r="12" fill="#90A0B2" stroke="#F9F9F5" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
