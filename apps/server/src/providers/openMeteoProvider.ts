import {
  computeAqiByStandard,
  type AirQualityReport,
  type AqiStandard,
  type DailyForecastPoint,
  type HourlyForecastPoint,
  type MinutelyPrecipitationPoint,
  type ResolvedLocation,
  type WeatherConditionGroup,
  type WeatherCurrent,
  type WeatherForecast
} from '@atmos/shared';
import {
  fetchJsonWithRetry,
  type AirQualityProvider,
  type GeocodingProvider,
  type WeatherProvider
} from './interfaces.js';

interface OpenMeteoWeatherResponse {
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m?: number;
  };
  minutely_15?: {
    time: string[];
    precipitation?: number[];
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    apparent_temperature?: number[];
    relative_humidity_2m?: number[];
    dew_point_2m?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    weather_code: number[];
    pressure_msl?: number[];
    visibility?: number[];
    wind_speed_10m?: number[];
    wind_direction_10m?: number[];
    uv_index?: number[];
    is_day?: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    sunrise?: string[];
    sunset?: string[];
    uv_index_max?: number[];
    precipitation_sum?: number[];
    precipitation_probability_max?: number[];
    wind_speed_10m_max?: number[];
  };
}

interface OpenMeteoAirQualityResponse {
  current?: {
    time: string;
    pm10?: number | null;
    pm2_5?: number | null;
    carbon_monoxide?: number | null;
    nitrogen_dioxide?: number | null;
    sulphur_dioxide?: number | null;
    ozone?: number | null;
    us_aqi?: number | null;
  };
  hourly?: {
    time: string[];
    pm10?: Array<number | null>;
    pm2_5?: Array<number | null>;
    us_aqi?: Array<number | null>;
  };
}

interface OpenMeteoGeoResponse {
  results?: Array<{
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    country?: string;
    country_code?: string;
    admin1?: string;
    admin2?: string;
    timezone?: string;
  }>;
}

export function mapWmoCode(code: number): {
  group: WeatherConditionGroup;
  label: string;
  description: string;
  owmIcon: string;
} {
  if (code === 0) return { group: 'clear', label: 'Clear Sky', description: 'Clear sky', owmIcon: '01d' };
  if (code === 1) return { group: 'clear', label: 'Mainly Clear', description: 'Mainly clear sky', owmIcon: '01d' };
  if (code === 2) return { group: 'partly_cloudy', label: 'Partly Cloudy', description: 'Partly cloudy', owmIcon: '02d' };
  if (code === 3) return { group: 'cloudy', label: 'Overcast', description: 'Overcast sky', owmIcon: '04d' };
  if (code === 45 || code === 48) return { group: 'fog', label: 'Fog', description: 'Mist and fog', owmIcon: '50d' };
  if (code >= 51 && code <= 57) return { group: 'drizzle', label: 'Drizzle', description: 'Light drizzle', owmIcon: '09d' };
  if ((code >= 61 && code <= 63) || code === 80 || code === 81) {
    return { group: 'rain', label: 'Rain', description: 'Rain showers', owmIcon: '10d' };
  }
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return { group: 'heavy_rain', label: 'Heavy Rain', description: 'Heavy rainfall', owmIcon: '10d' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { group: 'snow', label: 'Snow', description: 'Snowfall', owmIcon: '13d' };
  }
  if (code >= 95) {
    return { group: 'thunderstorm', label: 'Thunderstorm', description: 'Thunderstorm activity', owmIcon: '11d' };
  }
  return { group: 'partly_cloudy', label: 'Cloudy', description: 'Variable cloud cover', owmIcon: '03d' };
}

export class OpenMeteoProvider
  implements WeatherProvider, AirQualityProvider, GeocodingProvider
{
  readonly name = 'Open-Meteo';

  async getWeatherAndForecast(
    lat: number,
    lon: number
  ): Promise<{ current: WeatherCurrent; forecast: WeatherForecast }> {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      timezone: 'auto',
      wind_speed_unit: 'ms',
      forecast_days: '7',
      current: [
        'temperature_2m',
        'relative_humidity_2m',
        'apparent_temperature',
        'is_day',
        'precipitation',
        'weather_code',
        'cloud_cover',
        'pressure_msl',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_gusts_10m'
      ].join(','),
      minutely_15: 'precipitation',
      hourly: [
        'temperature_2m',
        'apparent_temperature',
        'relative_humidity_2m',
        'dew_point_2m',
        'precipitation_probability',
        'precipitation',
        'weather_code',
        'pressure_msl',
        'visibility',
        'wind_speed_10m',
        'wind_direction_10m',
        'uv_index',
        'is_day'
      ].join(','),
      daily: [
        'weather_code',
        'temperature_2m_max',
        'temperature_2m_min',
        'sunrise',
        'sunset',
        'uv_index_max',
        'precipitation_sum',
        'precipitation_probability_max',
        'wind_speed_10m_max'
      ].join(',')
    });

    const data = await fetchJsonWithRetry<OpenMeteoWeatherResponse>(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      {},
      { provider: 'Open-Meteo Weather' }
    );

    const nowMs = Date.now();
    // Find current/nearest hourly index for visibility, dew point, uv_index, precipitation_probability
    let nearestHourIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < data.hourly.time.length; i++) {
      const diff = Math.abs(Date.parse(data.hourly.time[i]) - nowMs);
      if (diff < minDiff) {
        minDiff = diff;
        nearestHourIdx = i;
      }
    }

    const mapped = mapWmoCode(data.current.weather_code);
    const isDay = data.current.is_day === 1;
    const iconCode = isDay ? mapped.owmIcon : mapped.owmIcon.replace('d', 'n');

    const current: WeatherCurrent = {
      temperatureC: data.current.temperature_2m,
      feelsLikeC: data.current.apparent_temperature,
      highTempC: data.daily.temperature_2m_max?.[0],
      lowTempC: data.daily.temperature_2m_min?.[0],
      humidityPercent: data.current.relative_humidity_2m,
      dewPointC: data.hourly.dew_point_2m?.[nearestHourIdx],
      pressureHpa: data.current.pressure_msl,
      visibilityMeters: data.hourly.visibility?.[nearestHourIdx],
      windSpeedMs: data.current.wind_speed_10m,
      windDirectionDeg: data.current.wind_direction_10m,
      windGustMs: data.current.wind_gusts_10m,
      uvIndex: data.hourly.uv_index?.[nearestHourIdx],
      precipitationProbability: data.hourly.precipitation_probability?.[nearestHourIdx],
      precipitationMm: data.current.precipitation,
      cloudCoverPercent: data.current.cloud_cover,
      conditionGroup:
        data.current.wind_speed_10m * 3.6 >= 45 && mapped.group === 'clear'
          ? 'windy'
          : mapped.group,
      conditionLabel: mapped.label,
      conditionDescription: mapped.description,
      weatherCode: data.current.weather_code,
      owmIconCode: iconCode,
      isDay,
      sunrise: data.daily.sunrise?.[0],
      sunset: data.daily.sunset?.[0],
      observedAt: new Date(data.current.time).toISOString(),
      provider: 'Open-Meteo',
      providerAttribution: 'Weather data by Open-Meteo.com (CC-BY 4.0)'
    };

    const hourly: HourlyForecastPoint[] = [];
    for (let i = 0; i < data.hourly.time.length; i++) {
      const t = data.hourly.time[i];
      if (Date.parse(t) < nowMs - 3600_000) continue;
      if (hourly.length >= 48) break;
      const wmo = mapWmoCode(data.hourly.weather_code[i]);
      hourly.push({
        time: new Date(t).toISOString(),
        temperatureC: data.hourly.temperature_2m[i],
        feelsLikeC: data.hourly.apparent_temperature?.[i],
        humidityPercent: data.hourly.relative_humidity_2m?.[i],
        dewPointC: data.hourly.dew_point_2m?.[i],
        precipitationProbability: data.hourly.precipitation_probability?.[i],
        precipitationMm: data.hourly.precipitation?.[i],
        windSpeedMs: data.hourly.wind_speed_10m?.[i],
        windDirectionDeg: data.hourly.wind_direction_10m?.[i],
        uvIndex: data.hourly.uv_index?.[i],
        pressureHpa: data.hourly.pressure_msl?.[i],
        conditionGroup: wmo.group,
        conditionLabel: wmo.label,
        isDay: data.hourly.is_day?.[i] === 1
      });
    }

    const daily: DailyForecastPoint[] = data.daily.time.map((date, idx) => {
      const wmo = mapWmoCode(data.daily.weather_code[idx]);
      return {
        date,
        tempMaxC: data.daily.temperature_2m_max[idx],
        tempMinC: data.daily.temperature_2m_min[idx],
        precipitationProbabilityMax: data.daily.precipitation_probability_max?.[idx],
        precipitationSumMm: data.daily.precipitation_sum?.[idx],
        windSpeedMaxMs: data.daily.wind_speed_10m_max?.[idx],
        uvIndexMax: data.daily.uv_index_max?.[idx],
        sunrise: data.daily.sunrise?.[idx],
        sunset: data.daily.sunset?.[idx],
        conditionGroup: wmo.group,
        conditionLabel: wmo.label
      };
    });

    const minutely15: MinutelyPrecipitationPoint[] = [];
    if (data.minutely_15?.time?.length && data.minutely_15.precipitation) {
      for (let i = 0; i < data.minutely_15.time.length; i++) {
        const ms = Date.parse(data.minutely_15.time[i]);
        if (ms < nowMs - 15 * 60_000) continue;
        if (minutely15.length >= 16) break;
        minutely15.push({
          time: new Date(ms).toISOString(),
          precipitationMm: data.minutely_15.precipitation[i] ?? 0
        });
      }
    }

    const forecast: WeatherForecast = {
      hourly,
      daily,
      minutely15: minutely15.length > 0 ? minutely15 : undefined,
      supportsMinutelyResolution: minutely15.length > 0,
      fetchedAt: new Date().toISOString(),
      provider: 'Open-Meteo',
      providerAttribution: 'Weather data by Open-Meteo.com (CC-BY 4.0)'
    };

    return { current, forecast };
  }

  async getAirQuality(
    lat: number,
    lon: number,
    standard: AqiStandard
  ): Promise<AirQualityReport> {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      timezone: 'auto',
      current: [
        'pm10',
        'pm2_5',
        'carbon_monoxide',
        'nitrogen_dioxide',
        'sulphur_dioxide',
        'ozone',
        'us_aqi'
      ].join(','),
      hourly: 'pm10,pm2_5,us_aqi',
      forecast_days: '2'
    });

    const data = await fetchJsonWithRetry<OpenMeteoAirQualityResponse>(
      `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`,
      {},
      { provider: 'Open-Meteo Air Quality' }
    );

    const curr: NonNullable<OpenMeteoAirQualityResponse['current']> = data.current ?? {
      time: new Date().toISOString()
    };
    // Fallback if user asks for OWM_INDEX_1_5 while using Open-Meteo: calculate US_EPA or CPCB instead of faking 1-5
    const effectiveStandard: AqiStandard =
      standard === 'OWM_INDEX_1_5' ? 'CPCB_IN' : standard;

    const computed = computeAqiByStandard(effectiveStandard, {
      pm25: curr.pm2_5 ?? null,
      pm10: curr.pm10 ?? null,
      coUgM3: curr.carbon_monoxide ?? null,
      no2: curr.nitrogen_dioxide ?? null,
      so2: curr.sulphur_dioxide ?? null,
      o3: curr.ozone ?? null,
      providerUsAqi: curr.us_aqi ?? null
    });

    const nowMs = Date.now();
    const hourlyTrend: AirQualityReport['hourlyTrend'] = [];
    if (data.hourly?.time?.length) {
      for (let i = 0; i < data.hourly.time.length; i++) {
        const ms = Date.parse(data.hourly.time[i]);
        if (ms < nowMs - 3 * 3600_000) continue;
        if (hourlyTrend.length >= 24) break;
        const pm25 = data.hourly.pm2_5?.[i] ?? null;
        const pm10 = data.hourly.pm10?.[i] ?? null;
        const usAqi = data.hourly.us_aqi?.[i] ?? null;
        const pointAqi =
          effectiveStandard === 'US_EPA'
            ? usAqi
            : computeAqiByStandard('CPCB_IN', { pm25, pm10 }).aqiValue;
        hourlyTrend.push({
          time: new Date(ms).toISOString(),
          aqi: pointAqi,
          pm25,
          pm10
        });
      }
    }

    return {
      ...computed,
      spatialPrecisionNote:
        'Regional atmospheric model (~11 km resolution) via Open-Meteo / CAMS — reflects area conditions rather than street-level sensors.',
      hourlyTrend,
      observedAt: curr.time ? new Date(curr.time).toISOString() : new Date().toISOString(),
      provider: 'Open-Meteo Air Quality',
      providerAttribution: 'Air quality modelled via Open-Meteo / Copernicus CAMS'
    };
  }

  async searchLocations(query: string, limit = 6): Promise<ResolvedLocation[]> {
    const params = new URLSearchParams({
      name: query,
      count: String(limit),
      language: 'en',
      format: 'json'
    });

    const data = await fetchJsonWithRetry<OpenMeteoGeoResponse>(
      `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
      {},
      { provider: 'Open-Meteo Geocoding' }
    );

    return (data.results ?? []).map((item) => ({
      name: item.name,
      locality: item.admin2,
      region: item.admin1,
      country: item.country,
      countryCode: item.country_code,
      lat: item.latitude,
      lon: item.longitude,
      timezone: item.timezone,
      provider: 'Open-Meteo Geocoding'
    }));
  }

  async reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation> {
    return {
      name: `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      lat,
      lon,
      provider: 'Coordinate Fallback'
    };
  }
}
