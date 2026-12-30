import type {
  ActivityFactorContribution,
  ActivitySuitabilityResult,
  ActivityType,
  AirQualityReport,
  DailyBriefing,
  DevicePreferences,
  EnvironmentalSnapshot,
  NotificationCategory,
  NotificationSeverity,
  RecommendationItem,
  WeatherCurrent,
  WeatherForecast
} from '../types/environmental.js';
import { compareAqiShift, getAqiCategory } from '../utils/aqi.js';

export interface PreviousAlertState {
  lastAqiValue?: number | null;
  lastAqiStandard?: string;
  lastAqiCategoryRank?: number;
  lastConditionGroup?: string;
  lastLocationName?: string;
}

export interface EvaluatedAlertCandidate {
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  sourceLabel: 'ATMOS Environmental Advisory' | 'Provider Warning';
  deepLink: string;
  dedupeKey: string;
  environmentalSnapshot: {
    aqiValue?: number | null;
    aqiStandard?: AirQualityReport['standard'];
    aqiCategory?: string;
    temperatureC?: number;
    precipitationProbability?: number;
    observedAt?: string;
  };
}

/**
 * Evaluates weather, rainfall, and air quality against preferences with hysteresis & deduplication.
 */
export function evaluateEnvironmentalAlerts(
  snapshot: EnvironmentalSnapshot,
  prefs: Pick<
    DevicePreferences,
    'aqiStandard' | 'aqiAlertThreshold' | 'rainProbabilityThreshold' | 'enabledCategories'
  >,
  previousState?: PreviousAlertState,
  triggerReason: 'location_change' | 'scheduled_poll' = 'scheduled_poll'
): EvaluatedAlertCandidate[] {
  const candidates: EvaluatedAlertCandidate[] = [];
  const { weather, forecast, airQuality, location } = snapshot;
  const locSlug = `${location.lat.toFixed(2)},${location.lon.toFixed(2)}`;
  const aqi = airQuality.aqiValue;
  const currentCategory = getAqiCategory(airQuality.standard, aqi);

  // 1. Air Quality Evaluation (same standard comparisons + hysteresis)
  if (prefs.enabledCategories.aqi && aqi !== null && airQuality.standard !== 'OWM_INDEX_1_5') {
    const threshold = prefs.aqiAlertThreshold;
    const hysteresisExit = Math.max(25, threshold - 15);
    const prevSameStd = previousState?.lastAqiStandard === airQuality.standard;
    const prevRank = prevSameStd ? (previousState?.lastAqiCategoryRank ?? -1) : -1;

    // Deterioration or threshold crossing
    if (aqi >= threshold) {
      const shift = prevSameStd
        ? compareAqiShift(airQuality.standard, previousState?.lastAqiValue, aqi)
        : null;

      if (triggerReason === 'location_change' || !prevSameStd || currentCategory.rank > prevRank) {
        const severity: NotificationSeverity =
          aqi >= 300 ? 'critical' : aqi >= 200 ? 'warning' : 'advisory';
        candidates.push({
          category:
            shift?.direction === 'worsened' && prevRank >= 0
              ? 'aqi_deterioration'
              : 'aqi_threshold',
          severity,
          title: aqi >= 200 ? 'Poor air quality detected' : 'Unhealthy air detected',
          message: `Air quality near ${location.name} is ${currentCategory.label} (${aqi} ${airQuality.standardLabel}, observed ${formatShortTime(airQuality.observedAt)}). Consider reducing prolonged outdoor exertion.`,
          sourceLabel: 'ATMOS Environmental Advisory',
          deepLink: '/air-quality',
          dedupeKey: `aqi:${airQuality.standard}:${currentCategory.level}:${locSlug}`,
          environmentalSnapshot: {
            aqiValue: aqi,
            aqiStandard: airQuality.standard,
            aqiCategory: currentCategory.label,
            temperatureC: weather.temperatureC,
            observedAt: airQuality.observedAt
          }
        });
      }
    } else if (
      prevSameStd &&
      typeof previousState?.lastAqiValue === 'number' &&
      previousState.lastAqiValue >= threshold &&
      aqi <= hysteresisExit
    ) {
      // Improvement with hysteresis buffer so oscillating readings don't spam
      candidates.push({
        category: 'aqi_improvement',
        severity: 'info',
        title: 'Air quality has improved',
        message: `Air quality near ${location.name} has improved to ${currentCategory.label} (${aqi} ${airQuality.standardLabel}).`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/air-quality',
        dedupeKey: `aqi-improved:${airQuality.standard}:${currentCategory.level}:${locSlug}`,
        environmentalSnapshot: {
          aqiValue: aqi,
          aqiStandard: airQuality.standard,
          aqiCategory: currentCategory.label,
          temperatureC: weather.temperatureC,
          observedAt: airQuality.observedAt
        }
      });
    }

    // Pollutant-specific PM2.5 spike check (> 90 µg/m³)
    const pm25 = airQuality.pollutants.find((p) => p.code === 'pm25')?.value;
    if (typeof pm25 === 'number' && pm25 >= 90 && aqi < threshold) {
      candidates.push({
        category: 'pollutant_spike',
        severity: 'warning',
        title: 'Elevated PM2.5 concentration',
        message: `PM2.5 near ${location.name} reached ${pm25.toFixed(1)} µg/m³. Sensitive groups should limit intense outdoor activity.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/air-quality',
        dedupeKey: `pm25-spike:${locSlug}`,
        environmentalSnapshot: {
          aqiValue: aqi,
          aqiStandard: airQuality.standard,
          aqiCategory: currentCategory.label,
          observedAt: airQuality.observedAt
        }
      });
    }
  }

  // 2. Rainfall Prediction Windows (never fabricate minutely from hourly)
  if (prefs.enabledCategories.rain) {
    const rainThreshold = prefs.rainProbabilityThreshold;
    const nowMs = Date.now();

    // Check genuine 15-min resolution first if supported
    if (forecast.supportsMinutelyResolution && forecast.minutely15?.length) {
      const within30m = forecast.minutely15.find((m) => {
        const diff = Date.parse(m.time) - nowMs;
        return (
          diff >= 0 &&
          diff <= 35 * 60_000 &&
          (m.precipitationMm >= 0.2 || (m.precipitationProbability ?? 0) >= rainThreshold)
        );
      });

      if (within30m) {
        candidates.push({
          category: 'rain_imminent',
          severity: 'advisory',
          title: 'Rain expected within 30 minutes',
          message: `Precipitation (${within30m.precipitationMm.toFixed(1)} mm) is forecast near ${location.name} around ${formatShortTime(within30m.time)}. Carry an umbrella.`,
          sourceLabel: 'ATMOS Environmental Advisory',
          deepLink: '/forecast',
          dedupeKey: `rain-30m:${locSlug}`,
          environmentalSnapshot: {
            temperatureC: weather.temperatureC,
            precipitationProbability: within30m.precipitationProbability,
            observedAt: within30m.time
          }
        });
      }
    }

    // Check next 1-2 hours from hourly forecast
    const upcoming2h = forecast.hourly
      .filter((h) => {
        const diff = Date.parse(h.time) - nowMs;
        return diff >= -15 * 60_000 && diff <= 2 * 3600_000;
      })
      .slice(0, 2);

    const highProbHour = upcoming2h.find(
      (h) =>
        (h.precipitationProbability ?? 0) >= rainThreshold ||
        (h.precipitationMm ?? 0) >= 0.5
    );

    if (highProbHour && candidates.every((c) => c.category !== 'rain_imminent')) {
      const diffHours = Math.max(0, (Date.parse(highProbHour.time) - nowMs) / 3600_000);
      const windowText = diffHours <= 1 ? 'within the next hour' : 'within the next 2 hours';
      const probText =
        typeof highProbHour.precipitationProbability === 'number'
          ? ` (${highProbHour.precipitationProbability}% probability)`
          : '';
      const isHeavy = (highProbHour.precipitationMm ?? 0) >= 7.5 || highProbHour.conditionGroup === 'heavy_rain';

      candidates.push({
        category: isHeavy ? 'heavy_rain' : 'rain_imminent',
        severity: isHeavy ? 'warning' : 'advisory',
        title: isHeavy ? 'Heavy rainfall expected soon' : 'Rain expected soon',
        message: `${isHeavy ? 'Heavy rain' : 'Rain'} is forecast near ${location.name} ${windowText}${probText}. Consider carrying rain protection.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/forecast',
        dedupeKey: `rain-hourly:${isHeavy ? 'heavy' : 'normal'}:${locSlug}`,
        environmentalSnapshot: {
          temperatureC: weather.temperatureC,
          precipitationProbability: highProbHour.precipitationProbability,
          observedAt: highProbHour.time
        }
      });
    }
  }

  // 3. Severe Weather & Hazards (clearly labelled as ATMOS advisory, not official government warning)
  if (prefs.enabledCategories.severeWeather) {
    if (weather.conditionGroup === 'thunderstorm') {
      candidates.push({
        category: 'thunderstorm',
        severity: 'critical',
        title: 'Thunderstorm conditions detected',
        message: `Thunderstorm activity reported near ${location.name}. Seek indoor shelter and monitor official local advisories.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/dashboard',
        dedupeKey: `thunderstorm:${locSlug}`,
        environmentalSnapshot: {
          temperatureC: weather.temperatureC,
          observedAt: weather.observedAt
        }
      });
    }

    const windKmh = weather.windSpeedMs * 3.6;
    if (windKmh >= 45) {
      candidates.push({
        category: 'strong_wind',
        severity: windKmh >= 65 ? 'critical' : 'warning',
        title: 'Strong winds advisory',
        message: `Sustained winds of ${Math.round(windKmh)} km/h near ${location.name}. Use caution when cycling or driving.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/dashboard',
        dedupeKey: `wind:${locSlug}`,
        environmentalSnapshot: {
          temperatureC: weather.temperatureC,
          observedAt: weather.observedAt
        }
      });
    }
  }

  // 4. Heat & UV
  if (prefs.enabledCategories.uvAndHeat) {
    if (weather.feelsLikeC >= 40 || weather.temperatureC >= 40) {
      candidates.push({
        category: 'extreme_heat',
        severity: 'warning',
        title: 'High heat exposure advisory',
        message: `Temperature feels like ${Math.round(weather.feelsLikeC)}°C near ${location.name}. Stay hydrated and avoid peak afternoon sun.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/dashboard',
        dedupeKey: `heat:${locSlug}`,
        environmentalSnapshot: {
          temperatureC: weather.temperatureC,
          observedAt: weather.observedAt
        }
      });
    }

    if (typeof weather.uvIndex === 'number' && weather.uvIndex >= 8) {
      candidates.push({
        category: 'high_uv',
        severity: 'advisory',
        title: 'Very high UV index',
        message: `UV index is ${weather.uvIndex.toFixed(1)} near ${location.name}. Apply SPF 30+ sun protection and seek shade.`,
        sourceLabel: 'ATMOS Environmental Advisory',
        deepLink: '/dashboard',
        dedupeKey: `uv:${locSlug}`,
        environmentalSnapshot: {
          temperatureC: weather.temperatureC,
          observedAt: weather.observedAt
        }
      });
    }
  }

  return candidates;
}

/**
 * Generates explainable personal environmental recommendations from actual observed metrics.
 */
export function generateRecommendations(
  weather: WeatherCurrent,
  forecast: WeatherForecast,
  airQuality: AirQualityReport
): RecommendationItem[] {
  const items: RecommendationItem[] = [];
  const nextRain = forecast.hourly
    .slice(0, 6)
    .find((h) => (h.precipitationProbability ?? 0) >= 50 || (h.precipitationMm ?? 0) >= 0.4);

  if (nextRain || weather.conditionGroup === 'rain' || weather.conditionGroup === 'heavy_rain') {
    items.push({
      id: 'rec-rain',
      category: 'rain',
      severity: weather.conditionGroup === 'heavy_rain' ? 'warning' : 'advisory',
      title: 'Carry rain protection',
      advice: nextRain
        ? `Rain probability reaches ${nextRain.precipitationProbability ?? 'elevated'}% around ${formatShortTime(nextRain.time)}. Keep an umbrella or waterproof outer layer handy.`
        : 'Active rainfall detected in current conditions. Plan covered transit.',
      basis: `Condition: ${weather.conditionLabel}; Forecast precip prob: ${nextRain?.precipitationProbability ?? weather.precipitationProbability ?? 0}%`
    });
  }

  if (airQuality.aqiValue !== null) {
    const cat = getAqiCategory(airQuality.standard, airQuality.aqiValue);
    if (cat.rank >= 3) {
      items.push({
        id: 'rec-aqi',
        category: 'air',
        severity: cat.rank >= 4 ? 'critical' : 'warning',
        title: 'Reduce prolonged outdoor exertion',
        advice: `Air quality is ${cat.label} (${airQuality.aqiValue} ${airQuality.standardLabel}). Move high-intensity workouts indoors or wear a well-fitted N95/FFP2 respirator outdoors.`,
        basis: `${airQuality.standardLabel}: ${airQuality.aqiValue} (${airQuality.dominantPollutant ?? 'composite'})`
      });
    } else if (cat.rank <= 1) {
      items.push({
        id: 'rec-aqi-good',
        category: 'air',
        severity: 'info',
        title: 'Favourable air for outdoor movement',
        advice: `Air quality is ${cat.label} (${airQuality.aqiValue} ${airQuality.standardLabel}). Good window for open-air ventilation or outdoor exercise.`,
        basis: `${airQuality.standardLabel}: ${airQuality.aqiValue}`
      });
    }
  }

  if (weather.feelsLikeC >= 34) {
    items.push({
      id: 'rec-heat',
      category: 'heat',
      severity: weather.feelsLikeC >= 40 ? 'warning' : 'advisory',
      title: 'Prioritise hydration',
      advice: `Apparent temperature is ${Math.round(weather.feelsLikeC)}°C with ${weather.humidityPercent}% humidity. Carry water and pace outdoor travel.`,
      basis: `Feels like ${Math.round(weather.feelsLikeC)}°C, Humidity ${weather.humidityPercent}%`
    });
  }

  if (typeof weather.uvIndex === 'number' && weather.uvIndex >= 6) {
    items.push({
      id: 'rec-uv',
      category: 'uv',
      severity: weather.uvIndex >= 8 ? 'warning' : 'advisory',
      title: 'Use UV protection',
      advice: `UV index is ${weather.uvIndex.toFixed(1)}. Wear UV-protective sunglasses, broad-spectrum sunscreen, and limit direct midday exposure.`,
      basis: `Observed UV Index: ${weather.uvIndex.toFixed(1)}`
    });
  }

  if (weather.windSpeedMs * 3.6 >= 35) {
    items.push({
      id: 'rec-wind',
      category: 'wind',
      severity: 'advisory',
      title: 'Account for crosswinds',
      advice: `Wind speed is ${Math.round(weather.windSpeedMs * 3.6)} km/h. Expect headwinds when cycling and secure light outdoor items.`,
      basis: `Wind speed: ${Math.round(weather.windSpeedMs * 3.6)} km/h`
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'rec-balanced',
      category: 'activity',
      severity: 'info',
      title: 'Balanced environmental conditions',
      advice: 'No immediate weather or air-quality triggers detected. Standard outdoor routines are well supported.',
      basis: `Temp ${Math.round(weather.temperatureC)}°C, Humidity ${weather.humidityPercent}%`
    });
  }

  return items;
}

export function generateDailyBriefing(snapshot: EnvironmentalSnapshot): DailyBriefing {
  const { location, weather, forecast, airQuality } = snapshot;
  const recs = generateRecommendations(weather, forecast, airQuality);

  const next12h = forecast.hourly.slice(0, 12);
  const rainWindow = next12h.find((h) => (h.precipitationProbability ?? 0) >= 45);
  const maxTemp = next12h.length
    ? Math.max(...next12h.map((h) => h.temperatureC))
    : weather.temperatureC;
  const minTemp = next12h.length
    ? Math.min(...next12h.map((h) => h.temperatureC))
    : weather.temperatureC;

  const bestHour = findBestOutdoorWindow(forecast, airQuality);

  return {
    generatedAt: new Date().toISOString(),
    locationName: location.name,
    headline: `${weather.conditionLabel} at ${Math.round(weather.temperatureC)}°C with ${airQuality.categoryLabel} air quality`,
    currentConditionsSummary: `Currently ${Math.round(weather.temperatureC)}°C (feels like ${Math.round(weather.feelsLikeC)}°C), ${weather.humidityPercent}% humidity, and winds at ${Math.round(weather.windSpeedMs * 3.6)} km/h.`,
    expectedWeatherChanges: rainWindow
      ? `Temperatures range between ${Math.round(minTemp)}°C and ${Math.round(maxTemp)}°C over the next 12 hours, with precipitation likelihood rising around ${formatShortTime(rainWindow.time)} (${rainWindow.precipitationProbability}%).`
      : `Expect temperatures between ${Math.round(minTemp)}°C and ${Math.round(maxTemp)}°C over the next 12 hours with low precipitation likelihood.`,
    airQualityOutlook:
      airQuality.aqiValue !== null
        ? `${airQuality.standardLabel} is currently ${airQuality.aqiValue} (${airQuality.categoryLabel})${airQuality.dominantPollutant ? `, led by ${airQuality.dominantPollutant}` : ''}. ${airQuality.spatialPrecisionNote}`
        : `Air quality index is currently unavailable for ${location.name}.`,
    precautions: recs.map((r) => `${r.title}: ${r.advice}`),
    recommendedOutdoorWindow: bestHour,
    disclaimer:
      'ATMOS briefings are informational environmental advisories based on meteorological and modelled air-quality data—not medical diagnoses or official emergency warnings.'
  };
}

interface ActivityRule {
  label: string;
  weights: {
    aqi: number;
    temperature: number;
    rain: number;
    wind: number;
    humidity: number;
    uv: number;
  };
  idealTempRangeC: [number, number];
  maxWindKmh: number;
  rainSensitivity: number;
  aqiSensitivity: number;
}

const ACTIVITY_RULES: Record<ActivityType, ActivityRule> = {
  walking: {
    label: 'Walking',
    weights: { aqi: 0.30, temperature: 0.22, rain: 0.24, wind: 0.08, humidity: 0.08, uv: 0.08 },
    idealTempRangeC: [12, 29],
    maxWindKmh: 42,
    rainSensitivity: 1.0,
    aqiSensitivity: 1.0
  },
  running: {
    label: 'Running',
    weights: { aqi: 0.36, temperature: 0.24, rain: 0.16, wind: 0.08, humidity: 0.10, uv: 0.06 },
    idealTempRangeC: [8, 23],
    maxWindKmh: 38,
    rainSensitivity: 0.85,
    aqiSensitivity: 1.25
  },
  cycling: {
    label: 'Cycling',
    weights: { aqi: 0.28, temperature: 0.18, rain: 0.24, wind: 0.20, humidity: 0.05, uv: 0.05 },
    idealTempRangeC: [12, 28],
    maxWindKmh: 28,
    rainSensitivity: 1.15,
    aqiSensitivity: 1.1
  },
  cricket: {
    label: 'Cricket',
    weights: { aqi: 0.24, temperature: 0.20, rain: 0.30, wind: 0.10, humidity: 0.08, uv: 0.08 },
    idealTempRangeC: [15, 31],
    maxWindKmh: 32,
    rainSensitivity: 1.35,
    aqiSensitivity: 1.0
  },
  outdoor_exercise: {
    label: 'Outdoor Exercise',
    weights: { aqi: 0.34, temperature: 0.22, rain: 0.18, wind: 0.08, humidity: 0.10, uv: 0.08 },
    idealTempRangeC: [12, 26],
    maxWindKmh: 36,
    rainSensitivity: 1.0,
    aqiSensitivity: 1.2
  },
  commuting: {
    label: 'General Commuting',
    weights: { aqi: 0.22, temperature: 0.15, rain: 0.33, wind: 0.18, humidity: 0.06, uv: 0.06 },
    idealTempRangeC: [8, 33],
    maxWindKmh: 48,
    rainSensitivity: 1.1,
    aqiSensitivity: 0.85
  }
};

function scoreLinearRange(value: number, idealMin: number, idealMax: number, hardMin: number, hardMax: number): number {
  if (value >= idealMin && value <= idealMax) return 100;
  if (value < idealMin) {
    if (value <= hardMin) return 0;
    return Math.round(((value - hardMin) / (idealMin - hardMin)) * 100);
  }
  if (value >= hardMax) return 0;
  return Math.round(((hardMax - value) / (hardMax - idealMax)) * 100);
}

/**
 * Evaluates activity suitability (0–100) with severe condition overrides.
 * Explicitly non-medical and informational.
 */
export function evaluateActivitySuitability(
  activity: ActivityType,
  weather: WeatherCurrent,
  forecast: WeatherForecast,
  airQuality: AirQualityReport
): ActivitySuitabilityResult {
  const rule = ACTIVITY_RULES[activity];
  const factors: ActivityFactorContribution[] = [];
  const reducedReasons: string[] = [];
  const disclaimer =
    'Informational comfort & condition index only — not a medically validated safety guarantee.';

  const windKmh = weather.windSpeedMs * 3.6;
  const rainProb = weather.precipitationProbability ?? forecast.hourly[0]?.precipitationProbability ?? 0;
  const uv = weather.uvIndex ?? forecast.hourly[0]?.uvIndex ?? null;
  const aqi = airQuality.aqiValue;

  // Severe overrides
  let overridden = false;
  let overrideReason: string | undefined;

  if (weather.conditionGroup === 'thunderstorm') {
    overridden = true;
    overrideReason = 'Active thunderstorm conditions make outdoor activity hazardous.';
  } else if (weather.conditionGroup === 'heavy_rain') {
    overridden = true;
    overrideReason = 'Heavy rainfall significantly degrades visibility and surface traction.';
  } else if (aqi !== null && airQuality.standard !== 'OWM_INDEX_1_5' && aqi >= 300) {
    overridden = true;
    overrideReason = `Severe air pollution (${aqi} ${airQuality.standardLabel}) overrides other favourable metrics.`;
  } else if (weather.feelsLikeC >= 43 || weather.temperatureC <= -5) {
    overridden = true;
    overrideReason = `Extreme apparent temperature (${Math.round(weather.feelsLikeC)}°C) creates severe thermal stress.`;
  }

  // Factor scores (0-100)
  const tempScore = scoreLinearRange(
    weather.feelsLikeC,
    rule.idealTempRangeC[0],
    rule.idealTempRangeC[1],
    -2,
    43
  );
  factors.push({
    factor: 'temperature',
    label: 'Thermal comfort',
    impact: tempScore >= 75 ? 'positive' : tempScore >= 45 ? 'neutral' : 'penalty',
    detail: `Feels like ${Math.round(weather.feelsLikeC)}°C (ideal ${rule.idealTempRangeC[0]}–${rule.idealTempRangeC[1]}°C)`
  });
  if (tempScore < 60) reducedReasons.push(`Feels-like temperature of ${Math.round(weather.feelsLikeC)}°C is outside ideal range.`);

  let aqiScore = 70; // neutral fallback when missing
  if (aqi !== null) {
    if (airQuality.standard === 'OWM_INDEX_1_5') {
      aqiScore = Math.max(0, 100 - (aqi - 1) * 25);
    } else {
      const penalizedAqi = aqi * rule.aqiSensitivity;
      aqiScore = Math.max(0, Math.min(100, Math.round(100 - (penalizedAqi / 260) * 100)));
    }
    factors.push({
      factor: 'aqi',
      label: 'Air quality',
      impact: aqiScore >= 75 ? 'positive' : aqiScore >= 45 ? 'neutral' : 'penalty',
      detail: `${aqi} ${airQuality.standardLabel} (${airQuality.categoryLabel})`
    });
    if (aqiScore < 60) reducedReasons.push(`Elevated ${airQuality.standardLabel} (${aqi}, ${airQuality.categoryLabel}).`);
  } else {
    factors.push({
      factor: 'aqi',
      label: 'Air quality',
      impact: 'neutral',
      detail: 'Air quality reading unavailable'
    });
  }

  const rainScore = Math.max(0, Math.min(100, Math.round(100 - rainProb * rule.rainSensitivity)));
  factors.push({
    factor: 'rain',
    label: 'Precipitation risk',
    impact: rainScore >= 75 ? 'positive' : rainScore >= 45 ? 'neutral' : 'penalty',
    detail: `${rainProb}% precipitation probability`
  });
  if (rainScore < 60) reducedReasons.push(`Rain probability at ${rainProb}% reduces outdoor comfort.`);

  const windScore = scoreLinearRange(windKmh, 0, rule.maxWindKmh * 0.6, -1, rule.maxWindKmh * 1.6);
  factors.push({
    factor: 'wind',
    label: 'Wind',
    impact: windScore >= 75 ? 'positive' : windScore >= 45 ? 'neutral' : 'penalty',
    detail: `${Math.round(windKmh)} km/h`
  });
  if (windScore < 60) reducedReasons.push(`Wind speed of ${Math.round(windKmh)} km/h adds drag/exposure.`);

  const humScore = scoreLinearRange(weather.humidityPercent, 30, 68, 5, 98);
  factors.push({
    factor: 'humidity',
    label: 'Humidity',
    impact: humScore >= 75 ? 'positive' : humScore >= 45 ? 'neutral' : 'penalty',
    detail: `${weather.humidityPercent}% relative humidity`
  });
  if (humScore < 55) reducedReasons.push(`High relative humidity (${weather.humidityPercent}%) increases perceived exertion.`);

  const uvScore = uv === null ? 80 : scoreLinearRange(uv, 0, 5, -1, 12);
  factors.push({
    factor: 'uv',
    label: 'UV exposure',
    impact: uv === null ? 'neutral' : uvScore >= 75 ? 'positive' : uvScore >= 45 ? 'neutral' : 'penalty',
    detail: uv !== null ? `UV Index ${uv.toFixed(1)}` : 'UV data unavailable'
  });
  if (uv !== null && uvScore < 55) reducedReasons.push(`High UV index (${uv.toFixed(1)}) calls for sun protection.`);

  let score = Math.round(
    aqiScore * rule.weights.aqi +
      tempScore * rule.weights.temperature +
      rainScore * rule.weights.rain +
      windScore * rule.weights.wind +
      humScore * rule.weights.humidity +
      uvScore * rule.weights.uv
  );

  if (overridden) {
    score = Math.min(score, 22);
    if (overrideReason) reducedReasons.unshift(overrideReason);
    factors.unshift({
      factor: 'aqi',
      label: 'Severe override',
      impact: 'override',
      detail: overrideReason ?? 'Severe environmental condition active'
    });
  }

  const rating: ActivitySuitabilityResult['rating'] =
    score >= 82
      ? 'Optimal'
      : score >= 66
        ? 'Favourable'
        : score >= 48
          ? 'Fair'
          : score >= 28
            ? 'Unfavourable'
            : 'Avoid';

  return {
    activity,
    label: rule.label,
    score,
    rating,
    dataAvailability: aqi !== null && uv !== null ? 'complete' : 'partial',
    overriddenBySevereCondition: overridden,
    overrideReason,
    factors,
    reducedSuitabilityReasons: reducedReasons,
    bestTimeWindow: findBestOutdoorWindow(forecast, airQuality),
    disclaimer
  };
}

export function evaluateAllActivities(
  weather: WeatherCurrent,
  forecast: WeatherForecast,
  airQuality: AirQualityReport
): ActivitySuitabilityResult[] {
  const activities: ActivityType[] = [
    'walking',
    'running',
    'cycling',
    'cricket',
    'outdoor_exercise',
    'commuting'
  ];
  return activities.map((act) =>
    evaluateActivitySuitability(act, weather, forecast, airQuality)
  );
}

function findBestOutdoorWindow(
  forecast: WeatherForecast,
  airQuality: AirQualityReport
): string | null {
  const hours = forecast.hourly.slice(0, 12);
  if (hours.length === 0) return null;

  let bestScore = -1;
  let bestStart: string | null = null;

  for (const h of hours) {
    const tempScore = scoreLinearRange(h.feelsLikeC ?? h.temperatureC, 14, 27, -2, 42);
    const rainScore = 100 - (h.precipitationProbability ?? 0);
    const windScore = scoreLinearRange((h.windSpeedMs ?? 3) * 3.6, 0, 22, -1, 55);
    const uvPenalty = (h.uvIndex ?? 3) > 7 ? -15 : 0;
    const total = tempScore * 0.4 + rainScore * 0.4 + windScore * 0.2 + uvPenalty;
    if (total > bestScore) {
      bestScore = total;
      bestStart = h.time;
    }
  }

  if (!bestStart) return null;
  const startLabel = formatShortTime(bestStart);
  const endDate = new Date(Date.parse(bestStart) + 3600_000);
  const endLabel = formatShortTime(endDate.toISOString());
  const aqiCaveat =
    airQuality.aqiValue !== null && getAqiCategory(airQuality.standard, airQuality.aqiValue).rank >= 3
      ? ' (note: current elevated AQI still warrants caution)'
      : '';

  return `${startLabel} – ${endLabel}${aqiCaveat}`;
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
