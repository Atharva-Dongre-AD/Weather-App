import { z } from 'zod';

export const coordinatesSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(100000).optional(),
  timestamp: z.string().datetime().optional()
});

export const cityQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(15).optional().default(6)
});

export const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
  city: z.string().trim().min(1).max(120).optional(),
  aqiStandard: z.enum(['CPCB_IN', 'US_EPA', 'OWM_INDEX_1_5']).optional()
}).refine(
  (data) => (data.lat !== undefined && data.lon !== undefined) || Boolean(data.city),
  { message: 'Either lat & lon coordinates or a city name is required.' }
);

export const savedLocationSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.enum(['Home', 'Work', 'College', 'Custom']),
  name: z.string().trim().min(1).max(120),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  country: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  createdAt: z.string().datetime()
});

export const preferencesUpdateSchema = z.object({
  temperatureUnit: z.enum(['celsius', 'fahrenheit']).optional(),
  windSpeedUnit: z.enum(['kmh', 'ms', 'mph']).optional(),
  aqiStandard: z.enum(['CPCB_IN', 'US_EPA', 'OWM_INDEX_1_5']).optional(),
  rainProbabilityThreshold: z.number().int().min(10).max(100).optional(),
  aqiAlertThreshold: z.number().int().min(50).max(500).optional(),
  enabledCategories: z
    .object({
      aqi: z.boolean(),
      rain: z.boolean(),
      severeWeather: z.boolean(),
      uvAndHeat: z.boolean(),
      locationChange: z.boolean()
    })
    .optional(),
  cooldownMinutes: z.number().int().min(15).max(720).optional(),
  quietHours: z
    .object({
      enabled: z.boolean(),
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(0).max(23)
    })
    .optional(),
  backgroundMonitoring: z
    .object({
      mode: z.enum(['last_known', 'home', 'work', 'disabled']),
      expiryHours: z.number().int().min(1).max(168)
    })
    .optional(),
  savedLocations: z.array(savedLocationSchema).max(10).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  reducedMotion: z.boolean().optional()
});

export const deviceLocationUpdateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
  locationName: z.string().trim().max(120).optional(),
  monitoringConsent: z.boolean().optional(),
  source: z.enum(['gps_active', 'manual']).optional().default('gps_active')
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256)
  }),
  userAgent: z.string().max(500).optional()
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048).optional()
});
