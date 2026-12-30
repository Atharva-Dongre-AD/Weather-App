export type TemperatureUnit = 'celsius' | 'fahrenheit';
export type WindSpeedUnit = 'kmh' | 'ms' | 'mph';
export type ThemePreference = 'light' | 'dark' | 'system';
export type AqiStandard = 'CPCB_IN' | 'US_EPA' | 'OWM_INDEX_1_5';

export type LocationTrackingState =
  | 'detecting'
  | 'live'
  | 'last_known'
  | 'manual'
  | 'denied'
  | 'unavailable'
  | 'low_accuracy'
  | 'outdated';

export type BackgroundMonitoringMode =
  | 'last_known'
  | 'home'
  | 'work'
  | 'disabled';

export interface Coordinates {
  lat: number;
  lon: number;
  accuracy?: number;
  timestamp?: string;
}

export interface SavedLocation {
  id: string;
  label: 'Home' | 'Work' | 'College' | 'Custom';
  name: string;
  lat: number;
  lon: number;
  country?: string;
  region?: string;
  createdAt: string;
}

export interface ResolvedLocation {
  name: string;
  locality?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lon: number;
  timezone?: string;
  provider: string;
}

export type WeatherConditionGroup =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'snow'
  | 'windy';

export interface WeatherCurrent {
  temperatureC: number;
  feelsLikeC: number;
  highTempC?: number;
  lowTempC?: number;
  humidityPercent: number;
  dewPointC?: number;
  pressureHpa?: number;
  visibilityMeters?: number;
  windSpeedMs: number;
  windDirectionDeg?: number;
  windGustMs?: number;
  uvIndex?: number;
  precipitationProbability?: number;
  precipitationMm?: number;
  cloudCoverPercent?: number;
  conditionGroup: WeatherConditionGroup;
  conditionLabel: string;
  conditionDescription: string;
  weatherCode?: number;
  owmIconCode?: string;
  isDay: boolean;
  sunrise?: string;
  sunset?: string;
  observedAt: string;
  provider: string;
  providerAttribution: string;
}

export interface HourlyForecastPoint {
  time: string;
  temperatureC: number;
  feelsLikeC?: number;
  humidityPercent?: number;
  dewPointC?: number;
  precipitationProbability?: number;
  precipitationMm?: number;
  windSpeedMs?: number;
  windDirectionDeg?: number;
  uvIndex?: number;
  pressureHpa?: number;
  conditionGroup: WeatherConditionGroup;
  conditionLabel: string;
  isDay?: boolean;
}

export interface DailyForecastPoint {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProbabilityMax?: number;
  precipitationSumMm?: number;
  windSpeedMaxMs?: number;
  uvIndexMax?: number;
  sunrise?: string;
  sunset?: string;
  conditionGroup: WeatherConditionGroup;
  conditionLabel: string;
}

export interface MinutelyPrecipitationPoint {
  time: string;
  precipitationMm: number;
  precipitationProbability?: number;
}

export interface WeatherForecast {
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  minutely15?: MinutelyPrecipitationPoint[];
  supportsMinutelyResolution: boolean;
  fetchedAt: string;
  provider: string;
  providerAttribution: string;
}

export type AqiCategoryLevel =
  | 'good'
  | 'satisfactory'
  | 'moderate'
  | 'poor'
  | 'very_poor'
  | 'severe'
  | 'unhealthy_sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous'
  | 'unknown';

export interface PollutantMetric {
  code: 'pm25' | 'pm10' | 'co' | 'no2' | 'so2' | 'o3';
  label: string;
  value: number | null;
  unit: 'µg/m³' | 'mg/m³';
  subIndex?: number | null;
}

export interface AirQualityReport {
  standard: AqiStandard;
  standardLabel: string;
  aqiValue: number | null;
  scaleRangeLabel: string;
  categoryLevel: AqiCategoryLevel;
  categoryLabel: string;
  dominantPollutant: string | null;
  dataSufficiency: 'full' | 'partial' | 'provider_native' | 'insufficient';
  sufficiencyNote?: string;
  spatialPrecisionNote: string;
  pollutants: PollutantMetric[];
  hourlyTrend?: Array<{
    time: string;
    aqi: number | null;
    pm25: number | null;
    pm10: number | null;
  }>;
  observedAt: string;
  provider: string;
  providerAttribution: string;
}

export interface EnvironmentalSnapshot {
  location: ResolvedLocation;
  weather: WeatherCurrent;
  forecast: WeatherForecast;
  airQuality: AirQualityReport;
  cached?: boolean;
  stale?: boolean;
  fetchedAt: string;
}

export type NotificationCategory =
  | 'aqi_threshold'
  | 'aqi_deterioration'
  | 'aqi_improvement'
  | 'aqi_persistent'
  | 'pollutant_spike'
  | 'rain_imminent'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'extreme_heat'
  | 'strong_wind'
  | 'high_uv'
  | 'weather_change'
  | 'location_change'
  | 'system_test';

export type NotificationSeverity = 'info' | 'advisory' | 'warning' | 'critical';

export interface NotificationRecord {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  sourceLabel: 'ATMOS Environmental Advisory' | 'Provider Warning' | 'System Test';
  deepLink: string;
  locationName: string;
  coordinates?: { lat: number; lon: number };
  environmentalSnapshot?: {
    aqiValue?: number | null;
    aqiStandard?: AqiStandard;
    aqiCategory?: string;
    temperatureC?: number;
    precipitationProbability?: number;
    observedAt?: string;
  };
  dedupeKey: string;
  read: boolean;
  deliveryStatus: 'in_app_only' | 'pending' | 'sent' | 'failed';
  createdAt: string;
}

export interface DevicePreferences {
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  aqiStandard: AqiStandard;
  rainProbabilityThreshold: number;
  aqiAlertThreshold: number;
  enabledCategories: {
    aqi: boolean;
    rain: boolean;
    severeWeather: boolean;
    uvAndHeat: boolean;
    locationChange: boolean;
  };
  cooldownMinutes: number;
  quietHours: {
    enabled: boolean;
    startHour: number;
    endHour: number;
  };
  backgroundMonitoring: {
    mode: BackgroundMonitoringMode;
    expiryHours: number;
  };
  savedLocations: SavedLocation[];
  theme: ThemePreference;
  reducedMotion: boolean;
}

export interface RecommendationItem {
  id: string;
  category: 'air' | 'rain' | 'heat' | 'uv' | 'wind' | 'activity';
  severity: NotificationSeverity;
  title: string;
  advice: string;
  basis: string;
}

export interface DailyBriefing {
  generatedAt: string;
  locationName: string;
  headline: string;
  currentConditionsSummary: string;
  expectedWeatherChanges: string;
  airQualityOutlook: string;
  precautions: string[];
  recommendedOutdoorWindow: string | null;
  disclaimer: string;
}

export type ActivityType =
  | 'walking'
  | 'running'
  | 'cycling'
  | 'cricket'
  | 'outdoor_exercise'
  | 'commuting';

export interface ActivityFactorContribution {
  factor: 'aqi' | 'temperature' | 'rain' | 'wind' | 'humidity' | 'uv';
  label: string;
  impact: 'positive' | 'neutral' | 'penalty' | 'override';
  detail: string;
}

export interface ActivitySuitabilityResult {
  activity: ActivityType;
  label: string;
  score: number | null;
  rating: 'Optimal' | 'Favourable' | 'Fair' | 'Unfavourable' | 'Avoid' | 'Insufficient Data';
  dataAvailability: 'complete' | 'partial' | 'unavailable';
  overriddenBySevereCondition: boolean;
  overrideReason?: string;
  factors: ActivityFactorContribution[];
  reducedSuitabilityReasons: string[];
  bestTimeWindow: string | null;
  disclaimer: string;
}
