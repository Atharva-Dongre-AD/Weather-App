import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { configureVapid } from '../config/vapid.js';
import { DeviceModel } from '../models/Device.js';
import { NotificationHistoryModel } from '../models/NotificationHistory.js';
import { PreferenceModel } from '../models/Preference.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import { processDeviceEnvironmentalEvaluation } from '../services/alertPipelineService.js';
import type { EnvironmentalSnapshot } from '@atmos/shared';

const app = createApp();

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/atmos_test';

function makeHighAqiSnapshot(lat = 28.6139, lon = 77.209, aqiValue = 265): EnvironmentalSnapshot {
  return {
    location: {
      name: 'New Delhi',
      country: 'India',
      lat,
      lon,
      provider: 'Open-Meteo'
    },
    weather: {
      temperatureC: 31,
      feelsLikeC: 33,
      humidityPercent: 48,
      windSpeedMs: 2.5,
      uvIndex: 6,
      precipitationProbability: 75,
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
          time: new Date(Date.now() + 40 * 60_000).toISOString(),
          temperatureC: 30,
          precipitationProbability: 75,
          precipitationMm: 1.8,
          windSpeedMs: 2.5,
          uvIndex: 5,
          conditionGroup: 'rain',
          conditionLabel: 'Rain'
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
      aqiValue,
      categoryLevel: 'poor',
      categoryLabel: 'Poor',
      dominantPollutant: 'PM2.5',
      dataSufficiency: 'full',
      spatialPrecisionNote: 'Regional modelled data',
      pollutants: [
        { code: 'pm25', label: 'PM2.5', value: 110, unit: 'µg/m³', subIndex: aqiValue },
        { code: 'pm10', label: 'PM10', value: 190, unit: 'µg/m³', subIndex: 160 },
        { code: 'no2', label: 'NO₂', value: 45, unit: 'µg/m³', subIndex: 56 }
      ],
      observedAt: new Date().toISOString(),
      provider: 'Open-Meteo Air Quality',
      providerAttribution: 'Open-Meteo'
    },
    fetchedAt: new Date().toISOString()
  };
}

describe('ATMOS Server API Integration', () => {
  beforeAll(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    configureVapid();
  });

  beforeEach(async () => {
    await Promise.all([
      DeviceModel.deleteMany({}),
      PreferenceModel.deleteMany({}),
      PushSubscriptionModel.deleteMany({}),
      NotificationHistoryModel.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('returns healthy status from /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('validates coordinates and rejects out-of-range latitude/longitude', async () => {
    const res = await request(app).get('/api/v1/weather/current?lat=120&lon=73.85');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('registers a device and enforces strict cross-device isolation', async () => {
    const devA = await request(app).post('/api/v1/devices/register');
    const devB = await request(app).post('/api/v1/devices/register');

    expect(devA.status).toBe(201);
    expect(devA.body.deviceId).toBeTruthy();
    expect(devA.body.deviceToken).toBeTruthy();

    // Device A updates preferences
    const putRes = await request(app)
      .put('/api/v1/preferences')
      .set('x-device-id', devA.body.deviceId)
      .set('x-device-token', devA.body.deviceToken)
      .send({ aqiAlertThreshold: 120, theme: 'dark' });

    expect(putRes.status).toBe(200);
    expect(putRes.body.preferences.aqiAlertThreshold).toBe(120);

    // Device B trying to use Device A's ID with Device B's token must fail 401
    const spoofRes = await request(app)
      .get('/api/v1/preferences')
      .set('x-device-id', devA.body.deviceId)
      .set('x-device-token', devB.body.deviceToken);

    expect(spoofRes.status).toBe(401);

    // Unauthenticated access must fail 401
    const noAuthRes = await request(app).get('/api/v1/notifications');
    expect(noAuthRes.status).toBe(401);
  });

  it('handles push subscription, test notification creation, and notification read/delete lifecycle', async () => {
    const reg = await request(app).post('/api/v1/devices/register');
    const headers = {
      'x-device-id': reg.body.deviceId,
      'x-device-token': reg.body.deviceToken
    };

    const subRes = await request(app)
      .post('/api/v1/push/subscribe')
      .set(headers)
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/mock-endpoint-12345',
        keys: {
          p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
          auth: 'tBHItJI5svbpez7KI4CCXg'
        }
      });

    expect(subRes.status).toBe(201);
    expect(subRes.body.subscribed).toBe(true);

    // Trigger evaluation pipeline directly against high-AQI + rain snapshot and verify deduplication
    const device = await DeviceModel.findOne({ deviceId: reg.body.deviceId });
    expect(device).toBeTruthy();

    const snap = makeHighAqiSnapshot();
    const firstAlerts = await processDeviceEnvironmentalEvaluation(
      device!,
      snap,
      'location_change',
      false
    );
    expect(firstAlerts.length).toBeGreaterThanOrEqual(2);

    // Second evaluation within cooldown window must deduplicate
    const secondAlerts = await processDeviceEnvironmentalEvaluation(
      device!,
      snap,
      'scheduled_poll',
      false
    );
    expect(secondAlerts.length).toBe(0);

    // List notifications
    const listRes = await request(app).get('/api/v1/notifications').set(headers);
    expect(listRes.status).toBe(200);
    expect(listRes.body.notifications.length).toBeGreaterThanOrEqual(2);
    expect(listRes.body.unreadCount).toBeGreaterThanOrEqual(2);

    const firstId = listRes.body.notifications[0].id;
    const readRes = await request(app)
      .patch(`/api/v1/notifications/${firstId}/read`)
      .set(headers);
    expect(readRes.status).toBe(200);
    expect(readRes.body.notification.read).toBe(true);

    const delRes = await request(app)
      .delete(`/api/v1/notifications/${firstId}`)
      .set(headers);
    expect(delRes.status).toBe(200);

    // Unsubscribe and delete device data
    const unsubRes = await request(app).delete('/api/v1/push/unsubscribe').set(headers);
    expect(unsubRes.status).toBe(200);

    const wipeRes = await request(app).delete('/api/v1/devices/me').set(headers);
    expect(wipeRes.status).toBe(200);
    expect(wipeRes.body.deleted).toBe(true);

    const afterWipe = await request(app).get('/api/v1/preferences').set(headers);
    expect(afterWipe.status).toBe(401);
  });

  it('fetches weather and air quality via mocked upstream provider cleanly', async () => {
    const mockFetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('geocoding-api.open-meteo.com')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 1,
                name: 'Mumbai',
                latitude: 19.076,
                longitude: 72.8777,
                country: 'India',
                country_code: 'IN',
                admin1: 'Maharashtra',
                timezone: 'Asia/Kolkata'
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.includes('air-quality-api.open-meteo.com')) {
        return new Response(
          JSON.stringify({
            current: {
              time: '2026-12-30T10:00',
              pm2_5: 42,
              pm10: 76,
              carbon_monoxide: 500,
              nitrogen_dioxide: 30,
              sulphur_dioxide: 12,
              ozone: 45,
              us_aqi: 117
            },
            hourly: {
              time: ['2026-12-30T10:00'],
              pm2_5: [42],
              pm10: [76],
              us_aqi: [117]
            }
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          timezone: 'Asia/Kolkata',
          current: {
            time: '2026-12-30T10:00',
            temperature_2m: 28.4,
            relative_humidity_2m: 64,
            apparent_temperature: 30.1,
            is_day: 1,
            precipitation: 0,
            weather_code: 2,
            cloud_cover: 40,
            pressure_msl: 1012,
            wind_speed_10m: 4.2,
            wind_direction_10m: 240
          },
          hourly: {
            time: ['2026-12-30T10:00'],
            temperature_2m: [28.4],
            apparent_temperature: [30.1],
            relative_humidity_2m: [64],
            dew_point_2m: [20.5],
            precipitation_probability: [15],
            precipitation: [0],
            weather_code: [2],
            pressure_msl: [1012],
            visibility: [10000],
            wind_speed_10m: [4.2],
            wind_direction_10m: [240],
            uv_index: [5.5],
            is_day: [1]
          },
          daily: {
            time: ['2026-12-30'],
            weather_code: [2],
            temperature_2m_max: [31],
            temperature_2m_min: [22],
            sunrise: ['2026-12-30T07:10'],
            sunset: ['2026-12-30T18:12'],
            uv_index_max: [6],
            precipitation_sum: [0],
            precipitation_probability_max: [20],
            wind_speed_10m_max: [5.5]
          }
        }),
        { status: 200 }
      );
    });

    const res = await request(app).get('/api/v1/snapshot?city=Mumbai&aqiStandard=CPCB_IN');
    expect(res.status).toBe(200);
    expect(res.body.location.name).toBe('Mumbai');
    expect(res.body.weather.temperatureC).toBeCloseTo(28.4);
    expect(res.body.airQuality.standard).toBe('CPCB_IN');
    expect(res.body.airQuality.aqiValue).toBeGreaterThan(0);

    mockFetch.mockRestore();
  });
});
