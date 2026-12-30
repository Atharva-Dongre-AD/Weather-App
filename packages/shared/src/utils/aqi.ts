import type {
  AqiCategoryLevel,
  AqiStandard,
  PollutantMetric
} from '../types/environmental.js';

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const CPCB_BREAKPOINTS: Record<'pm25' | 'pm10' | 'no2' | 'o3' | 'co_mg' | 'so2', Breakpoint[]> = {
  pm25: [
    { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
    { cLow: 30, cHigh: 60, iLow: 51, iHigh: 100 },
    { cLow: 60, cHigh: 90, iLow: 101, iHigh: 200 },
    { cLow: 90, cHigh: 120, iLow: 201, iHigh: 300 },
    { cLow: 120, cHigh: 250, iLow: 301, iHigh: 400 },
    { cLow: 250, cHigh: 500, iLow: 401, iHigh: 500 }
  ],
  pm10: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100, cHigh: 250, iLow: 101, iHigh: 200 },
    { cLow: 250, cHigh: 350, iLow: 201, iHigh: 300 },
    { cLow: 350, cHigh: 430, iLow: 301, iHigh: 400 },
    { cLow: 430, cHigh: 600, iLow: 401, iHigh: 500 }
  ],
  no2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80, cHigh: 180, iLow: 101, iHigh: 200 },
    { cLow: 180, cHigh: 280, iLow: 201, iHigh: 300 },
    { cLow: 280, cHigh: 400, iLow: 301, iHigh: 400 },
    { cLow: 400, cHigh: 800, iLow: 401, iHigh: 500 }
  ],
  o3: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100, cHigh: 168, iLow: 101, iHigh: 200 },
    { cLow: 168, cHigh: 208, iLow: 201, iHigh: 300 },
    { cLow: 208, cHigh: 748, iLow: 301, iHigh: 400 },
    { cLow: 748, cHigh: 1000, iLow: 401, iHigh: 500 }
  ],
  co_mg: [
    { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
    { cLow: 1.0, cHigh: 2.0, iLow: 51, iHigh: 100 },
    { cLow: 2.0, cHigh: 10.0, iLow: 101, iHigh: 200 },
    { cLow: 10.0, cHigh: 17.0, iLow: 201, iHigh: 300 },
    { cLow: 17.0, cHigh: 34.0, iLow: 301, iHigh: 400 },
    { cLow: 34.0, cHigh: 60.0, iLow: 401, iHigh: 500 }
  ],
  so2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80, cHigh: 380, iLow: 101, iHigh: 200 },
    { cLow: 380, cHigh: 800, iLow: 201, iHigh: 300 },
    { cLow: 800, cHigh: 1600, iLow: 301, iHigh: 400 },
    { cLow: 1600, cHigh: 2600, iLow: 401, iHigh: 500 }
  ]
};

// Updated 2024 US EPA PM2.5 and standard PM10 breakpoints (µg/m³)
const US_EPA_PM25_BREAKPOINTS: Breakpoint[] = [
  { cLow: 0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 500 }
];

const US_EPA_PM10_BREAKPOINTS: Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 604, iLow: 301, iHigh: 500 }
];

function computeSubIndex(concentration: number, breakpoints: Breakpoint[]): number {
  const c = Math.max(0, concentration);
  for (let i = 0; i < breakpoints.length; i++) {
    const bp = breakpoints[i];
    if (c <= bp.cHigh || i === breakpoints.length - 1) {
      const clamped = Math.min(c, bp.cHigh);
      const ratio = (clamped - bp.cLow) / Math.max(0.0001, bp.cHigh - bp.cLow);
      return Math.round(bp.iLow + ratio * (bp.iHigh - bp.iLow));
    }
  }
  return 500;
}

export interface PollutantInput {
  pm25?: number | null;
  pm10?: number | null;
  coUgM3?: number | null;
  no2?: number | null;
  so2?: number | null;
  o3?: number | null;
  providerUsAqi?: number | null;
  providerOwmIndex?: number | null;
}

export interface AqiComputationResult {
  standard: AqiStandard;
  standardLabel: string;
  scaleRangeLabel: string;
  aqiValue: number | null;
  categoryLevel: AqiCategoryLevel;
  categoryLabel: string;
  dominantPollutant: string | null;
  dataSufficiency: 'full' | 'partial' | 'provider_native' | 'insufficient';
  sufficiencyNote?: string;
  pollutants: PollutantMetric[];
}

export function getAqiCategory(
  standard: AqiStandard,
  aqiValue: number | null
): { level: AqiCategoryLevel; label: string; rank: number } {
  if (aqiValue === null || Number.isNaN(aqiValue)) {
    return { level: 'unknown', label: 'Unavailable', rank: -1 };
  }

  if (standard === 'CPCB_IN') {
    if (aqiValue <= 50) return { level: 'good', label: 'Good', rank: 0 };
    if (aqiValue <= 100) return { level: 'satisfactory', label: 'Satisfactory', rank: 1 };
    if (aqiValue <= 200) return { level: 'moderate', label: 'Moderate', rank: 2 };
    if (aqiValue <= 300) return { level: 'poor', label: 'Poor', rank: 3 };
    if (aqiValue <= 400) return { level: 'very_poor', label: 'Very Poor', rank: 4 };
    return { level: 'severe', label: 'Severe', rank: 5 };
  }

  if (standard === 'US_EPA') {
    if (aqiValue <= 50) return { level: 'good', label: 'Good', rank: 0 };
    if (aqiValue <= 100) return { level: 'moderate', label: 'Moderate', rank: 1 };
    if (aqiValue <= 150) return { level: 'unhealthy_sensitive', label: 'Unhealthy for Sensitive Groups', rank: 2 };
    if (aqiValue <= 200) return { level: 'unhealthy', label: 'Unhealthy', rank: 3 };
    if (aqiValue <= 300) return { level: 'very_unhealthy', label: 'Very Unhealthy', rank: 4 };
    return { level: 'hazardous', label: 'Hazardous', rank: 5 };
  }

  // OWM 1-5 native qualitative scale (never scaled to 0-500)
  if (aqiValue <= 1) return { level: 'good', label: 'Good (Index 1/5)', rank: 0 };
  if (aqiValue <= 2) return { level: 'satisfactory', label: 'Fair (Index 2/5)', rank: 1 };
  if (aqiValue <= 3) return { level: 'moderate', label: 'Moderate (Index 3/5)', rank: 2 };
  if (aqiValue <= 4) return { level: 'poor', label: 'Poor (Index 4/5)', rank: 3 };
  return { level: 'very_poor', label: 'Very Poor (Index 5/5)', rank: 4 };
}

export function calculateCpcbAqi(input: PollutantInput): AqiComputationResult {
  const coMg = typeof input.coUgM3 === 'number' ? Math.round((input.coUgM3 / 1000) * 100) / 100 : null;

  const candidates: Array<{
    code: PollutantMetric['code'];
    label: string;
    value: number | null;
    unit: PollutantMetric['unit'];
    subIndex: number | null;
  }> = [
    {
      code: 'pm25',
      label: 'PM2.5',
      value: input.pm25 ?? null,
      unit: 'µg/m³',
      subIndex: typeof input.pm25 === 'number' ? computeSubIndex(input.pm25, CPCB_BREAKPOINTS.pm25) : null
    },
    {
      code: 'pm10',
      label: 'PM10',
      value: input.pm10 ?? null,
      unit: 'µg/m³',
      subIndex: typeof input.pm10 === 'number' ? computeSubIndex(input.pm10, CPCB_BREAKPOINTS.pm10) : null
    },
    {
      code: 'no2',
      label: 'NO₂',
      value: input.no2 ?? null,
      unit: 'µg/m³',
      subIndex: typeof input.no2 === 'number' ? computeSubIndex(input.no2, CPCB_BREAKPOINTS.no2) : null
    },
    {
      code: 'o3',
      label: 'O₃',
      value: input.o3 ?? null,
      unit: 'µg/m³',
      subIndex: typeof input.o3 === 'number' ? computeSubIndex(input.o3, CPCB_BREAKPOINTS.o3) : null
    },
    {
      code: 'co',
      label: 'CO',
      value: coMg,
      unit: 'mg/m³',
      subIndex: typeof coMg === 'number' ? computeSubIndex(coMg, CPCB_BREAKPOINTS.co_mg) : null
    },
    {
      code: 'so2',
      label: 'SO₂',
      value: input.so2 ?? null,
      unit: 'µg/m³',
      subIndex: typeof input.so2 === 'number' ? computeSubIndex(input.so2, CPCB_BREAKPOINTS.so2) : null
    }
  ];

  const valid = candidates.filter((p) => p.subIndex !== null);
  const hasParticulate = valid.some((p) => p.code === 'pm25' || p.code === 'pm10');

  let aqiValue: number | null = null;
  let dominantPollutant: string | null = null;
  let dataSufficiency: AqiComputationResult['dataSufficiency'] = 'insufficient';
  let sufficiencyNote: string | undefined;

  if (valid.length >= 3 && hasParticulate) {
    const dominant = valid.reduce((max, item) =>
      (item.subIndex ?? -1) > (max.subIndex ?? -1) ? item : max
    );
    aqiValue = dominant.subIndex;
    dominantPollutant = dominant.label;
    dataSufficiency = 'full';
    sufficiencyNote =
      'Calculated using Indian CPCB NAQI (0–500) breakpoints from latest available pollutant readings.';
  } else if (valid.length > 0 && hasParticulate) {
    const dominant = valid.reduce((max, item) =>
      (item.subIndex ?? -1) > (max.subIndex ?? -1) ? item : max
    );
    aqiValue = dominant.subIndex;
    dominantPollutant = dominant.label;
    dataSufficiency = 'partial';
    sufficiencyNote =
      'Partial CPCB calculation: fewer than 3 pollutants reported; PM2.5/PM10 sub-index shown.';
  } else {
    sufficiencyNote =
      'Insufficient particulate data (PM2.5/PM10 required) to compute CPCB NAQI.';
  }

  const category = getAqiCategory('CPCB_IN', aqiValue);

  return {
    standard: 'CPCB_IN',
    standardLabel: 'Indian CPCB NAQI',
    scaleRangeLabel: '0–500',
    aqiValue,
    categoryLevel: category.level,
    categoryLabel: category.label,
    dominantPollutant,
    dataSufficiency,
    sufficiencyNote,
    pollutants: candidates
  };
}

export function calculateUsEpaAqi(input: PollutantInput): AqiComputationResult {
  const coMg = typeof input.coUgM3 === 'number' ? Math.round((input.coUgM3 / 1000) * 100) / 100 : null;
  const pm25Sub = typeof input.pm25 === 'number' ? computeSubIndex(Math.floor(input.pm25 * 10) / 10, US_EPA_PM25_BREAKPOINTS) : null;
  const pm10Sub = typeof input.pm10 === 'number' ? computeSubIndex(Math.floor(input.pm10), US_EPA_PM10_BREAKPOINTS) : null;

  const pollutants: PollutantMetric[] = [
    { code: 'pm25', label: 'PM2.5', value: input.pm25 ?? null, unit: 'µg/m³', subIndex: pm25Sub },
    { code: 'pm10', label: 'PM10', value: input.pm10 ?? null, unit: 'µg/m³', subIndex: pm10Sub },
    { code: 'no2', label: 'NO₂', value: input.no2 ?? null, unit: 'µg/m³' },
    { code: 'o3', label: 'O₃', value: input.o3 ?? null, unit: 'µg/m³' },
    { code: 'co', label: 'CO', value: coMg, unit: 'mg/m³' },
    { code: 'so2', label: 'SO₂', value: input.so2 ?? null, unit: 'µg/m³' }
  ];

  let aqiValue: number | null = null;
  let dominantPollutant: string | null = null;
  let dataSufficiency: AqiComputationResult['dataSufficiency'] = 'insufficient';
  let sufficiencyNote: string | undefined;

  if (typeof input.providerUsAqi === 'number' && !Number.isNaN(input.providerUsAqi)) {
    aqiValue = Math.round(input.providerUsAqi);
    dataSufficiency = 'provider_native';
    sufficiencyNote = 'Direct US EPA AQI reported by air-quality provider.';
    if (pm25Sub !== null || pm10Sub !== null) {
      dominantPollutant = (pm25Sub ?? -1) >= (pm10Sub ?? -1) ? 'PM2.5' : 'PM10';
    }
  } else if (pm25Sub !== null || pm10Sub !== null) {
    aqiValue = Math.max(pm25Sub ?? 0, pm10Sub ?? 0);
    dominantPollutant = (pm25Sub ?? -1) >= (pm10Sub ?? -1) ? 'PM2.5' : 'PM10';
    dataSufficiency = pm25Sub !== null && pm10Sub !== null ? 'full' : 'partial';
    sufficiencyNote = 'Computed from PM2.5 / PM10 using US EPA AQI breakpoints.';
  } else {
    sufficiencyNote = 'Insufficient particulate data for US EPA AQI.';
  }

  const category = getAqiCategory('US_EPA', aqiValue);

  return {
    standard: 'US_EPA',
    standardLabel: 'US EPA AQI',
    scaleRangeLabel: '0–500',
    aqiValue,
    categoryLevel: category.level,
    categoryLabel: category.label,
    dominantPollutant,
    dataSufficiency,
    sufficiencyNote,
    pollutants
  };
}

export function computeAqiByStandard(
  standard: AqiStandard,
  input: PollutantInput
): AqiComputationResult {
  if (standard === 'US_EPA') {
    return calculateUsEpaAqi(input);
  }
  if (standard === 'OWM_INDEX_1_5') {
    const idx = typeof input.providerOwmIndex === 'number' ? input.providerOwmIndex : null;
    const category = getAqiCategory('OWM_INDEX_1_5', idx);
    const coMg = typeof input.coUgM3 === 'number' ? Math.round((input.coUgM3 / 1000) * 100) / 100 : null;
    return {
      standard: 'OWM_INDEX_1_5',
      standardLabel: 'OpenWeather Air Quality Index',
      scaleRangeLabel: '1–5',
      aqiValue: idx,
      categoryLevel: category.level,
      categoryLabel: category.label,
      dominantPollutant: null,
      dataSufficiency: idx !== null ? 'provider_native' : 'insufficient',
      sufficiencyNote:
        'OpenWeather native 1–5 scale displayed directly without scaling to 0–500.',
      pollutants: [
        { code: 'pm25', label: 'PM2.5', value: input.pm25 ?? null, unit: 'µg/m³' },
        { code: 'pm10', label: 'PM10', value: input.pm10 ?? null, unit: 'µg/m³' },
        { code: 'no2', label: 'NO₂', value: input.no2 ?? null, unit: 'µg/m³' },
        { code: 'o3', label: 'O₃', value: input.o3 ?? null, unit: 'µg/m³' },
        { code: 'co', label: 'CO', value: coMg, unit: 'mg/m³' },
        { code: 'so2', label: 'SO₂', value: input.so2 ?? null, unit: 'µg/m³' }
      ]
    };
  }
  return calculateCpcbAqi(input);
}

/**
 * Evaluates category shift between two readings on the SAME AQI standard.
 */
export function compareAqiShift(
  standard: AqiStandard,
  previousAqi: number | null | undefined,
  currentAqi: number | null | undefined
): {
  comparable: boolean;
  direction: 'worsened' | 'improved' | 'unchanged';
  delta: number | null;
  categoryChanged: boolean;
} {
  if (
    previousAqi === null ||
    previousAqi === undefined ||
    currentAqi === null ||
    currentAqi === undefined
  ) {
    return { comparable: false, direction: 'unchanged', delta: null, categoryChanged: false };
  }

  const prevCat = getAqiCategory(standard, previousAqi);
  const currCat = getAqiCategory(standard, currentAqi);
  const delta = currentAqi - previousAqi;
  const categoryChanged = prevCat.rank !== currCat.rank;

  if (currCat.rank > prevCat.rank || delta >= 25) {
    return { comparable: true, direction: 'worsened', delta, categoryChanged };
  }
  if (currCat.rank < prevCat.rank || delta <= -25) {
    return { comparable: true, direction: 'improved', delta, categoryChanged };
  }
  return { comparable: true, direction: 'unchanged', delta, categoryChanged: false };
}
