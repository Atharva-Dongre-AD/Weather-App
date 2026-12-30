import {
  clusterCoordinatesKey,
  type AirQualityReport,
  type AqiStandard,
  type EnvironmentalSnapshot,
  type ResolvedLocation,
  type WeatherCurrent,
  type WeatherForecast
} from '@atmos/shared';
import { getCachedJson, setCachedJson } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { ProviderError } from '../providers/interfaces.js';
import { NominatimProvider } from '../providers/nominatimProvider.js';
import { OpenMeteoProvider } from '../providers/openMeteoProvider.js';
import { OpenWeatherProvider } from '../providers/openWeatherProvider.js';

const openMeteo = new OpenMeteoProvider();
const openWeather = new OpenWeatherProvider();
const nominatim = new NominatimProvider();

export class EnvironmentalService {
  async searchLocations(query: string, limit = 6): Promise<ResolvedLocation[]> {
    const cacheKey = `geo:search:${query.trim().toLowerCase()}:${limit}`;
    const cached = await getCachedJson<ResolvedLocation[]>(cacheKey);
    if (cached) return cached;

    try {
      const results = await openMeteo.searchLocations(query, limit);
      if (results.length > 0) {
        await setCachedJson(cacheKey, results, 3600);
        return results;
      }
    } catch (err) {
      logger.warn({ err }, 'Open-Meteo geocoding failed, trying fallback');
    }

    if (openWeather.isEnabled()) {
      try {
        const owmResults = await openWeather.searchLocations(query, limit);
        if (owmResults.length > 0) {
          await setCachedJson(cacheKey, owmResults, 3600);
          return owmResults;
        }
      } catch (err) {
        logger.warn({ err }, 'OpenWeather geocoding failed');
      }
    }

    const nomResults = await nominatim.searchLocations(query, limit);
    await setCachedJson(cacheKey, nomResults, 3600);
    return nomResults;
  }

  async reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation> {
    const cluster = clusterCoordinatesKey(lat, lon, 3);
    const cacheKey = `geo:reverse:${cluster}`;
    const cached = await getCachedJson<ResolvedLocation>(cacheKey);
    if (cached) return { ...cached, lat, lon };

    try {
      const resolved = await nominatim.reverseGeocode(lat, lon);
      await setCachedJson(cacheKey, resolved, 3600);
      return resolved;
    } catch (err) {
      logger.warn({ err }, 'Nominatim reverse geocoding failed, trying fallback');
    }

    if (openWeather.isEnabled()) {
      try {
        const owmResolved = await openWeather.reverseGeocode(lat, lon);
        await setCachedJson(cacheKey, owmResolved, 3600);
        return owmResolved;
      } catch (err) {
        logger.warn({ err }, 'OpenWeather reverse geocoding failed');
      }
    }

    return openMeteo.reverseGeocode(lat, lon);
  }

  async resolveLocationInput(params: {
    lat?: number;
    lon?: number;
    city?: string;
  }): Promise<ResolvedLocation> {
    if (typeof params.lat === 'number' && typeof params.lon === 'number') {
      return this.reverseGeocode(params.lat, params.lon);
    }
    if (params.city) {
      const matches = await this.searchLocations(params.city, 1);
      if (matches.length === 0) {
        throw new ProviderError('Geocoding', 404, `City "${params.city}" could not be found.`);
      }
      return matches[0];
    }
    throw new ProviderError('Geocoding', 400, 'Location coordinates or city name required.');
  }

  async getWeatherAndForecast(
    lat: number,
    lon: number
  ): Promise<{ current: WeatherCurrent; forecast: WeatherForecast; cached: boolean }> {
    const cluster = clusterCoordinatesKey(lat, lon, 2);
    const cacheKey = `weather:bundle:${cluster}`;
    const cached = await getCachedJson<{ current: WeatherCurrent; forecast: WeatherForecast }>(
      cacheKey
    );
    if (cached) {
      return { ...cached, cached: true };
    }

    try {
      const data = await openMeteo.getWeatherAndForecast(lat, lon);
      await setCachedJson(cacheKey, data, 300); // 5 min TTL
      return { ...data, cached: false };
    } catch (err) {
      logger.warn({ err }, 'Open-Meteo weather failed, checking OpenWeather fallback');
      if (openWeather.isEnabled()) {
        const data = await openWeather.getWeatherAndForecast(lat, lon);
        await setCachedJson(cacheKey, data, 300);
        return { ...data, cached: false };
      }
      throw err;
    }
  }

  async getAirQuality(
    lat: number,
    lon: number,
    standard: AqiStandard = 'CPCB_IN'
  ): Promise<{ airQuality: AirQualityReport; cached: boolean }> {
    const cluster = clusterCoordinatesKey(lat, lon, 2);
    const cacheKey = `aq:${standard}:${cluster}`;
    const cached = await getCachedJson<AirQualityReport>(cacheKey);
    if (cached) {
      return { airQuality: cached, cached: true };
    }

    try {
      const airQuality = await openMeteo.getAirQuality(lat, lon, standard);
      await setCachedJson(cacheKey, airQuality, 300);
      return { airQuality, cached: false };
    } catch (err) {
      logger.warn({ err }, 'Open-Meteo AQ failed, checking OpenWeather fallback');
      if (openWeather.isEnabled()) {
        const airQuality = await openWeather.getAirQuality(lat, lon, standard);
        await setCachedJson(cacheKey, airQuality, 300);
        return { airQuality, cached: false };
      }
      throw err;
    }
  }

  async getEnvironmentalSnapshot(params: {
    lat?: number;
    lon?: number;
    city?: string;
    aqiStandard?: AqiStandard;
  }): Promise<EnvironmentalSnapshot> {
    const location = await this.resolveLocationInput(params);
    const standard = params.aqiStandard ?? 'CPCB_IN';

    const [weatherRes, aqRes] = await Promise.all([
      this.getWeatherAndForecast(location.lat, location.lon),
      this.getAirQuality(location.lat, location.lon, standard)
    ]);

    return {
      location,
      weather: weatherRes.current,
      forecast: weatherRes.forecast,
      airQuality: aqRes.airQuality,
      cached: weatherRes.cached && aqRes.cached,
      stale: false,
      fetchedAt: new Date().toISOString()
    };
  }

  /**
   * Returns modelled regional observation points around a coordinate for MapLibre inspection.
   * Explicitly discrete grid points (never fabricated continuous heatmap coverage).
   */
  async getRegionalGridSamples(
    centerLat: number,
    centerLon: number,
    standard: AqiStandard = 'CPCB_IN'
  ): Promise<
    Array<{
      id: string;
      lat: number;
      lon: number;
      temperatureC: number;
      conditionLabel: string;
      aqiValue: number | null;
      aqiCategory: string;
      standard: AqiStandard;
      observedAt: string;
    }>
  > {
    const cluster = clusterCoordinatesKey(centerLat, centerLon, 1);
    const cacheKey = `map:grid:${standard}:${cluster}`;
    const cached = await getCachedJson<
      Array<{
        id: string;
        lat: number;
        lon: number;
        temperatureC: number;
        conditionLabel: string;
        aqiValue: number | null;
        aqiCategory: string;
        standard: AqiStandard;
        observedAt: string;
      }>
    >(cacheKey);
    if (cached) return cached;

    const offsets: Array<[string, number, number]> = [
      ['center', 0, 0],
      ['north', 0.18, 0],
      ['south', -0.18, 0],
      ['east', 0, 0.18],
      ['west', 0, -0.18]
    ];

    const samples = await Promise.all(
      offsets.map(async ([dir, dLat, dLon]) => {
        const lat = Math.max(-85, Math.min(85, centerLat + dLat));
        const lon = ((centerLon + dLon + 540) % 360) - 180;
        const [w, aq] = await Promise.all([
          this.getWeatherAndForecast(lat, lon),
          this.getAirQuality(lat, lon, standard)
        ]);
        return {
          id: `${dir}-${lat.toFixed(2)}-${lon.toFixed(2)}`,
          lat,
          lon,
          temperatureC: w.current.temperatureC,
          conditionLabel: w.current.conditionLabel,
          aqiValue: aq.airQuality.aqiValue,
          aqiCategory: aq.airQuality.categoryLabel,
          standard: aq.airQuality.standard,
          observedAt: aq.airQuality.observedAt
        };
      })
    );

    await setCachedJson(cacheKey, samples, 600);
    return samples;
  }
}

export const environmentalService = new EnvironmentalService();
