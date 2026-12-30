import {
  computeAqiByStandard,
  type AirQualityReport,
  type AqiStandard,
  type DailyForecastPoint,
  type HourlyForecastPoint,
  type ResolvedLocation,
  type WeatherConditionGroup,
  type WeatherCurrent,
  type WeatherForecast
} from '@atmos/shared';
import { env } from '../config/env.js';
import {
  fetchJsonWithRetry,
  ProviderError,
  type AirQualityProvider,
  type GeocodingProvider,
  type WeatherProvider
} from './interfaces.js';

interface OwmCurrentResponse {
  name: string;
  coord: { lat: number; lon: number };
  dt: number;
  sys: { country?: string; sunrise?: number; sunset?: number };
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
  };
  visibility?: number;
  wind: { speed: number; deg?: number; gust?: number };
  clouds?: { all: number };
  rain?: { '1h'?: number };
  weather: Array<{ id: number; main: string; description: string; icon: string }>;
}

interface OwmForecastResponse {
  list: Array<{
    dt: number;
    main: { temp: number; feels_like: number; humidity: number; pressure: number };
    wind: { speed: number; deg?: number };
    pop?: number;
    rain?: { '3h'?: number };
    weather: Array<{ id: number; main: string; description: string; icon: string }>;
  }>;
}

interface OwmAirPollutionResponse {
  list: Array<{
    dt: number;
    main: { aqi: number };
    components: {
      co: number;
      no2: number;
      o3: number;
      so2: number;
      pm2_5: number;
      pm10: number;
    };
  }>;
}

function mapOwmCondition(id: number): WeatherConditionGroup {
  if (id >= 200 && id < 300) return 'thunderstorm';
  if (id >= 300 && id < 400) return 'drizzle';
  if (id >= 500 && id < 600) return id >= 502 ? 'heavy_rain' : 'rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'fog';
  if (id === 800) return 'clear';
  if (id === 801 || id === 802) return 'partly_cloudy';
  return 'cloudy';
}

export class OpenWeatherProvider
  implements WeatherProvider, AirQualityProvider, GeocodingProvider
{
  readonly name = 'OpenWeatherMap';

  isEnabled(): boolean {
    return Boolean(env.OPENWEATHER_API_KEY && env.OPENWEATHER_API_KEY.trim().length > 8);
  }

  private assertKey(): string {
    if (!this.isEnabled()) {
      throw new ProviderError(this.name, 503, 'OPENWEATHER_API_KEY is not configured');
    }
    return env.OPENWEATHER_API_KEY;
  }

  async getWeatherAndForecast(
    lat: number,
    lon: number
  ): Promise<{ current: WeatherCurrent; forecast: WeatherForecast }> {
    const key = this.assertKey();
    const baseParams = `lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&units=metric&appid=${encodeURIComponent(key)}`;

    const [curr, fc] = await Promise.all([
      fetchJsonWithRetry<OwmCurrentResponse>(
        `https://api.openweathermap.org/data/2.5/weather?${baseParams}`,
        {},
        { provider: 'OpenWeather Current' }
      ),
      fetchJsonWithRetry<OwmForecastResponse>(
        `https://api.openweathermap.org/data/2.5/forecast?${baseParams}`,
        {},
        { provider: 'OpenWeather Forecast' }
      )
    ]);

    const w = curr.weather[0] ?? { id: 800, main: 'Clear', description: 'clear sky', icon: '01d' };
    const current: WeatherCurrent = {
      temperatureC: curr.main.temp,
      feelsLikeC: curr.main.feels_like,
      highTempC: curr.main.temp_max,
      lowTempC: curr.main.temp_min,
      humidityPercent: curr.main.humidity,
      pressureHpa: curr.main.pressure,
      visibilityMeters: curr.visibility,
      windSpeedMs: curr.wind.speed,
      windDirectionDeg: curr.wind.deg,
      windGustMs: curr.wind.gust,
      precipitationMm: curr.rain?.['1h'] ?? 0,
      cloudCoverPercent: curr.clouds?.all,
      conditionGroup: mapOwmCondition(w.id),
      conditionLabel: w.main,
      conditionDescription: w.description,
      owmIconCode: w.icon,
      isDay: w.icon.endsWith('d'),
      sunrise: curr.sys.sunrise ? new Date(curr.sys.sunrise * 1000).toISOString() : undefined,
      sunset: curr.sys.sunset ? new Date(curr.sys.sunset * 1000).toISOString() : undefined,
      observedAt: new Date(curr.dt * 1000).toISOString(),
      provider: 'OpenWeatherMap',
      providerAttribution: 'Weather data by OpenWeatherMap'
    };

    const hourly: HourlyForecastPoint[] = fc.list.slice(0, 16).map((item) => {
      const iw = item.weather[0] ?? { id: 800, main: 'Clear', description: 'clear', icon: '01d' };
      return {
        time: new Date(item.dt * 1000).toISOString(),
        temperatureC: item.main.temp,
        feelsLikeC: item.main.feels_like,
        humidityPercent: item.main.humidity,
        pressureHpa: item.main.pressure,
        precipitationProbability: typeof item.pop === 'number' ? Math.round(item.pop * 100) : undefined,
        precipitationMm: item.rain?.['3h'],
        windSpeedMs: item.wind.speed,
        windDirectionDeg: item.wind.deg,
        conditionGroup: mapOwmCondition(iw.id),
        conditionLabel: iw.main,
        isDay: iw.icon.endsWith('d')
      };
    });

    const dailyMap = new Map<string, typeof fc.list>();
    for (const item of fc.list) {
      const dayKey = new Date(item.dt * 1000).toISOString().slice(0, 10);
      const arr = dailyMap.get(dayKey) ?? [];
      arr.push(item);
      dailyMap.set(dayKey, arr);
    }

    const daily: DailyForecastPoint[] = Array.from(dailyMap.entries()).map(([date, items]) => {
      const temps = items.map((i) => i.main.temp);
      const mid = items[Math.floor(items.length / 2)] ?? items[0];
      const mw = mid.weather[0] ?? { id: 800, main: 'Clear' };
      return {
        date,
        tempMaxC: Math.max(...temps),
        tempMinC: Math.min(...temps),
        precipitationProbabilityMax: Math.round(
          Math.max(...items.map((i) => (i.pop ?? 0) * 100))
        ),
        precipitationSumMm: items.reduce((sum, i) => sum + (i.rain?.['3h'] ?? 0), 0),
        windSpeedMaxMs: Math.max(...items.map((i) => i.wind.speed)),
        conditionGroup: mapOwmCondition(mw.id),
        conditionLabel: mw.main
      };
    });

    return {
      current,
      forecast: {
        hourly,
        daily,
        supportsMinutelyResolution: false,
        fetchedAt: new Date().toISOString(),
        provider: 'OpenWeatherMap',
        providerAttribution: 'Weather data by OpenWeatherMap (3-hour step forecast)'
      }
    };
  }

  async getAirQuality(
    lat: number,
    lon: number,
    standard: AqiStandard
  ): Promise<AirQualityReport> {
    const key = this.assertKey();
    const data = await fetchJsonWithRetry<OwmAirPollutionResponse>(
      `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&appid=${encodeURIComponent(key)}`,
      {},
      { provider: 'OpenWeather Air Pollution' }
    );

    const entry = data.list[0];
    if (!entry) {
      throw new ProviderError(this.name, 502, 'Empty air pollution response');
    }

    const computed = computeAqiByStandard(standard, {
      pm25: entry.components.pm2_5,
      pm10: entry.components.pm10,
      coUgM3: entry.components.co,
      no2: entry.components.no2,
      so2: entry.components.so2,
      o3: entry.components.o3,
      providerOwmIndex: entry.main.aqi
    });

    return {
      ...computed,
      spatialPrecisionNote:
        'Area-level atmospheric pollution reading from OpenWeatherMap.',
      observedAt: new Date(entry.dt * 1000).toISOString(),
      provider: 'OpenWeatherMap',
      providerAttribution: 'Air pollution data by OpenWeatherMap'
    };
  }

  async searchLocations(query: string, limit = 6): Promise<ResolvedLocation[]> {
    const key = this.assertKey();
    const data = await fetchJsonWithRetry<
      Array<{ name: string; lat: number; lon: number; country: string; state?: string }>
    >(
      `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=${limit}&appid=${encodeURIComponent(key)}`,
      {},
      { provider: 'OpenWeather Geocoding' }
    );

    return data.map((item) => ({
      name: item.name,
      region: item.state,
      country: item.country,
      countryCode: item.country,
      lat: item.lat,
      lon: item.lon,
      provider: 'OpenWeatherMap'
    }));
  }

  async reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation> {
    const key = this.assertKey();
    const data = await fetchJsonWithRetry<
      Array<{ name: string; lat: number; lon: number; country: string; state?: string }>
    >(
      `https://api.openweathermap.org/geo/1.0/reverse?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&limit=1&appid=${encodeURIComponent(key)}`,
      {},
      { provider: 'OpenWeather Reverse Geocoding' }
    );
    const first = data[0];
    if (!first) {
      throw new ProviderError(this.name, 404, 'No location found');
    }
    return {
      name: first.name,
      region: first.state,
      country: first.country,
      countryCode: first.country,
      lat: first.lat,
      lon: first.lon,
      provider: 'OpenWeatherMap'
    };
  }
}
