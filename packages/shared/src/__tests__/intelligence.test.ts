import { describe, expect, it } from 'vitest';
import {
  calculateCpcbAqi,
  calculateUsEpaAqi,
  compareAqiShift,
  computeAqiByStandard,
  evaluateActivitySuitability,
  evaluateEnvironmentalAlerts,
  evaluateSignificantMove,
  haversineDistanceMeters,
  type EnvironmentalSnapshot
} from '../index.js';

function makeSnapshot(overrides?: Partial<EnvironmentalSnapshot>): EnvironmentalSnapshot {
  const base: EnvironmentalSnapshot = {
    location: {
      name: 'Pune',
      country: 'India',
      lat: 18.5204,
      lon: 73.8567,
      provider: 'Open-Meteo'
    },
    weather: {
      temperatureC: 26,
      feelsLikeC: 27,
      humidityPercent: 52,
      windSpeedMs: 3.5,
      uvIndex: 4,
      precipitationProbability: 10,
      conditionGroup: 'partly_cloudy',
      conditionLabel: 'Partly Cloudy',
      conditionDescription: 'Partly cloudy',
      isDay: true,
      observedAt: new Date().toISOString(),
      provider: 'Open-Meteo',
      providerAttribution: 'Open-Meteo'
    },
    forecast: {
      hourly: [
        {
          time: new Date(Date.now() + 30 * 60_000).toISOString(),
          temperatureC: 26,
          precipitationProbability: 15,
          precipitationMm: 0,
          windSpeedMs: 3.5,
          uvIndex: 4,
          conditionGroup: 'partly_cloudy',
          conditionLabel: 'Partly Cloudy'
        }
      ],
      daily: [],
      supportsMinutelyResolution: false,
      fetchedAt: new Date().toISOString(),
      provider: 'Open-Meteo',
      providerAttribution: 'Open-Meteo'
    },
    airQuality: {
      standard: 'CPCB_IN',
      standardLabel: 'Indian CPCB NAQI',
      scaleRangeLabel: '0–500',
      aqiValue: 48,
      categoryLevel: 'good',
      categoryLabel: 'Good',
      dominantPollutant: 'PM2.5',
      dataSufficiency: 'full',
      spatialPrecisionNote: 'Regional modelled data',
      pollutants: [
        { code: 'pm25', label: 'PM2.5', value: 28, unit: 'µg/m³', subIndex: 47 },
        { code: 'pm10', label: 'PM10', value: 42, unit: 'µg/m³', subIndex: 42 },
        { code: 'no2', label: 'NO₂', value: 22, unit: 'µg/m³', subIndex: 28 }
      ],
      observedAt: new Date().toISOString(),
      provider: 'Open-Meteo Air Quality',
      providerAttribution: 'Open-Meteo'
    },
    fetchedAt: new Date().toISOString()
  };

  return {
    ...base,
    ...overrides,
    location: { ...base.location, ...overrides?.location },
    weather: { ...base.weather, ...overrides?.weather },
    forecast: { ...base.forecast, ...overrides?.forecast },
    airQuality: { ...base.airQuality, ...overrides?.airQuality }
  };
}

describe('Geospatial utilities', () => {
  it('computes accurate Haversine distance between two points', () => {
    const a = { lat: 18.5204, lon: 73.8567 };
    const b = { lat: 18.5294, lon: 73.8567 }; // ~1 km north
    const dist = haversineDistanceMeters(a, b);
    expect(dist).toBeGreaterThan(950);
    expect(dist).toBeLessThan(1050);
  });

  it('ignores minor GPS jitter below 500m and respects 60s cooldown', () => {
    const prev = {
      lat: 18.5204,
      lon: 73.8567,
      accuracy: 20,
      timestamp: '2026-12-30T10:00:00.000Z'
    };
    const smallJitter = {
      lat: 18.521,
      lon: 73.857,
      accuracy: 25,
      timestamp: '2026-12-30T10:02:00.000Z'
    };
    expect(evaluateSignificantMove(prev, smallJitter).shouldRefresh).toBe(false);
    expect(evaluateSignificantMove(prev, smallJitter).reason).toBe('below_distance_threshold');

    const fastBigMove = {
      lat: 18.54,
      lon: 73.8567,
      accuracy: 25,
      timestamp: '2026-12-30T10:00:20.000Z'
    };
    expect(evaluateSignificantMove(prev, fastBigMove).shouldRefresh).toBe(false);
    expect(evaluateSignificantMove(prev, fastBigMove).reason).toBe('cooldown_active');

    const validMove = {
      lat: 18.54,
      lon: 73.8567,
      accuracy: 25,
      timestamp: '2026-12-30T10:02:00.000Z'
    };
    expect(evaluateSignificantMove(prev, validMove).shouldRefresh).toBe(true);
    expect(evaluateSignificantMove(prev, validMove).reason).toBe('significant_move');
  });

  it('rejects low-accuracy GPS fixes above threshold', () => {
    const res = evaluateSignificantMove(null, {
      lat: 18.52,
      lon: 73.85,
      accuracy: 5000,
      timestamp: '2026-12-30T10:00:00.000Z'
    });
    expect(res.shouldRefresh).toBe(false);
    expect(res.reason).toBe('low_accuracy_ignored');
  });
});

describe('AQI calculation standards', () => {
  it('computes Indian CPCB NAQI accurately using official breakpoints', () => {
    const result = calculateCpcbAqi({
      pm25: 90,
      pm10: 100,
      no2: 40,
      o3: 50
    });
    expect(result.standard).toBe('CPCB_IN');
    expect(result.aqiValue).toBe(200);
    expect(result.categoryLabel).toBe('Moderate');
    expect(result.dominantPollutant).toBe('PM2.5');
    expect(result.dataSufficiency).toBe('full');
  });

  it('keeps OpenWeather 1-5 scale isolated without multiplying to 0-500', () => {
    const owm = computeAqiByStandard('OWM_INDEX_1_5', {
      providerOwmIndex: 4,
      pm25: 80
    });
    expect(owm.aqiValue).toBe(4);
    expect(owm.scaleRangeLabel).toBe('1–5');
    expect(owm.categoryLabel).toContain('4/5');
  });

  it('computes US EPA AQI and detects worsening vs improvement on same standard', () => {
    const epa = calculateUsEpaAqi({ pm25: 65 });
    expect(epa.standard).toBe('US_EPA');
    expect(epa.aqiValue).toBeGreaterThan(150);
    expect(epa.categoryLevel).toBe('unhealthy');

    const worsened = compareAqiShift('CPCB_IN', 85, 220);
    expect(worsened.direction).toBe('worsened');
    expect(worsened.categoryChanged).toBe(true);

    const improved = compareAqiShift('CPCB_IN', 220, 75);
    expect(improved.direction).toBe('improved');
  });
});

describe('Environmental alert & suitability engines', () => {
  const defaultPrefs = {
    aqiStandard: 'CPCB_IN' as const,
    aqiAlertThreshold: 150,
    rainProbabilityThreshold: 60,
    enabledCategories: {
      aqi: true,
      rain: true,
      severeWeather: true,
      uvAndHeat: true,
      locationChange: true
    }
  };

  it('triggers unhealthy air alert when crossing threshold on location change', () => {
    const snap = makeSnapshot({
      airQuality: {
        ...makeSnapshot().airQuality,
        aqiValue: 215,
        categoryLevel: 'poor',
        categoryLabel: 'Poor'
      }
    });
    const alerts = evaluateEnvironmentalAlerts(snap, defaultPrefs, undefined, 'location_change');
    expect(alerts.some((a) => a.category === 'aqi_threshold' || a.category === 'aqi_deterioration')).toBe(true);
  });

  it('applies hysteresis for AQI improvement alerts', () => {
    const snap = makeSnapshot({
      airQuality: {
        ...makeSnapshot().airQuality,
        aqiValue: 120,
        categoryLevel: 'moderate',
        categoryLabel: 'Moderate'
      }
    });
    const alerts = evaluateEnvironmentalAlerts(
      snap,
      defaultPrefs,
      { lastAqiValue: 185, lastAqiStandard: 'CPCB_IN', lastAqiCategoryRank: 2 },
      'scheduled_poll'
    );
    expect(alerts.some((a) => a.category === 'aqi_improvement')).toBe(true);
  });

  it('triggers rain alert when hourly probability crosses threshold', () => {
    const snap = makeSnapshot({
      forecast: {
        hourly: [
          {
            time: new Date(Date.now() + 45 * 60_000).toISOString(),
            temperatureC: 24,
            precipitationProbability: 80,
            precipitationMm: 2.1,
            conditionGroup: 'rain',
            conditionLabel: 'Rain'
          }
        ],
        daily: [],
        supportsMinutelyResolution: false,
        fetchedAt: new Date().toISOString(),
        provider: 'Open-Meteo',
        providerAttribution: 'Open-Meteo'
      }
    });
    const alerts = evaluateEnvironmentalAlerts(snap, defaultPrefs);
    expect(alerts.some((a) => a.category === 'rain_imminent')).toBe(true);
  });

  it('overrides activity suitability score during severe thunderstorm or severe AQI', () => {
    const snap = makeSnapshot({
      weather: {
        ...makeSnapshot().weather,
        conditionGroup: 'thunderstorm',
        conditionLabel: 'Thunderstorm'
      }
    });
    const result = evaluateActivitySuitability('cricket', snap.weather, snap.forecast, snap.airQuality);
    expect(result.overriddenBySevereCondition).toBe(true);
    expect(result.score).toBeLessThanOrEqual(22);
    expect(result.rating).toBe('Avoid');
  });
});
