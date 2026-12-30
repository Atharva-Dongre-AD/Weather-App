import type {
  AirQualityReport,
  AqiStandard,
  ResolvedLocation,
  WeatherCurrent,
  WeatherForecast
} from '@atmos/shared';

export interface WeatherProvider {
  readonly name: string;
  getWeatherAndForecast(
    lat: number,
    lon: number
  ): Promise<{ current: WeatherCurrent; forecast: WeatherForecast }>;
}

export interface AirQualityProvider {
  readonly name: string;
  getAirQuality(lat: number, lon: number, standard: AqiStandard): Promise<AirQualityReport>;
}

export interface GeocodingProvider {
  readonly name: string;
  searchLocations(query: string, limit?: number): Promise<ResolvedLocation[]>;
  reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation>;
}

export class ProviderError extends Error {
  constructor(
    public readonly provider: string,
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export async function fetchJsonWithRetry<T>(
  url: string,
  options: RequestInit = {},
  {
    provider = 'external',
    timeoutMs = 8000,
    retries = 2
  }: { provider?: string; timeoutMs?: number; retries?: number } = {}
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!response.ok) {
        if (response.status >= 500 && attempt < retries) {
          await sleep(250 * Math.pow(2, attempt));
          continue;
        }
        const text = await response.text().catch(() => '');
        throw new ProviderError(
          provider,
          response.status,
          `HTTP ${response.status} from ${provider}: ${text.slice(0, 180)}`
        );
      }

      return (await response.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (err instanceof ProviderError && err.statusCode < 500 && err.statusCode !== 429) {
        throw err;
      }
      if (attempt < retries) {
        await sleep(250 * Math.pow(2, attempt));
      }
    }
  }

  if (lastError instanceof ProviderError) {
    throw lastError;
  }
  const msg = lastError instanceof Error ? lastError.message : 'Unknown provider failure';
  throw new ProviderError(provider, 502, msg);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
