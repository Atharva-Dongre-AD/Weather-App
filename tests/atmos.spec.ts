import { expect, test } from '@playwright/test';

function mockSnapshotPayload(city: string, lat: number, lon: number, aqiValue: number, rainProb: number) {
  return {
    location: {
      name: city,
      country: 'India',
      lat,
      lon,
      provider: 'Open-Meteo'
    },
    weather: {
      temperatureC: 27,
      feelsLikeC: 28,
      highTempC: 31,
      lowTempC: 21,
      humidityPercent: 58,
      dewPointC: 18,
      pressureHpa: 1013,
      visibilityMeters: 10000,
      windSpeedMs: 3.4,
      windDirectionDeg: 210,
      uvIndex: 5,
      precipitationProbability: rainProb,
      precipitationMm: 0,
      cloudCoverPercent: 35,
      conditionGroup: rainProb > 60 ? 'rain' : 'partly_cloudy',
      conditionLabel: rainProb > 60 ? 'Rain' : 'Partly Cloudy',
      conditionDescription: rainProb > 60 ? 'Rain showers' : 'Partly cloudy',
      isDay: true,
      sunrise: '2026-12-30T07:05:00.000Z',
      sunset: '2026-12-30T18:05:00.000Z',
      observedAt: '2026-12-30T10:00:00.000Z',
      provider: 'Open-Meteo',
      providerAttribution: 'Weather data by Open-Meteo.com (CC-BY 4.0)'
    },
    forecast: {
      hourly: [
        {
          time: new Date(Date.now() + 30 * 60_000).toISOString(),
          temperatureC: 27,
          feelsLikeC: 28,
          humidityPercent: 60,
          precipitationProbability: rainProb,
          precipitationMm: rainProb > 60 ? 2.4 : 0,
          windSpeedMs: 3.4,
          uvIndex: 5,
          pressureHpa: 1013,
          conditionGroup: rainProb > 60 ? 'rain' : 'partly_cloudy',
          conditionLabel: rainProb > 60 ? 'Rain' : 'Partly Cloudy'
        }
      ],
      daily: [
        {
          date: '2026-12-30',
          tempMaxC: 31,
          tempMinC: 21,
          precipitationProbabilityMax: rainProb,
          windSpeedMaxMs: 5.0,
          conditionGroup: 'partly_cloudy',
          conditionLabel: 'Partly Cloudy'
        }
      ],
      supportsMinutelyResolution: false,
      fetchedAt: '2026-12-30T10:00:00.000Z',
      provider: 'Open-Meteo',
      providerAttribution: 'Weather data by Open-Meteo.com (CC-BY 4.0)'
    },
    airQuality: {
      standard: 'CPCB_IN',
      standardLabel: 'Indian CPCB NAQI',
      scaleRangeLabel: '0–500',
      aqiValue,
      categoryLevel: aqiValue > 200 ? 'poor' : 'good',
      categoryLabel: aqiValue > 200 ? 'Poor' : 'Good',
      dominantPollutant: 'PM2.5',
      dataSufficiency: 'full',
      spatialPrecisionNote: 'Regional atmospheric model (~11 km resolution)',
      pollutants: [
        { code: 'pm25', label: 'PM2.5', value: aqiValue > 200 ? 105 : 22, unit: 'µg/m³', subIndex: aqiValue },
        { code: 'pm10', label: 'PM10', value: aqiValue > 200 ? 175 : 42, unit: 'µg/m³', subIndex: 90 },
        { code: 'no2', label: 'NO₂', value: 25, unit: 'µg/m³', subIndex: 31 },
        { code: 'o3', label: 'O₃', value: 44, unit: 'µg/m³', subIndex: 44 },
        { code: 'co', label: 'CO', value: 0.45, unit: 'mg/m³', subIndex: 22 },
        { code: 'so2', label: 'SO₂', value: 9, unit: 'µg/m³', subIndex: 11 }
      ],
      hourlyTrend: [{ time: '2026-12-30T10:00:00.000Z', aqi: aqiValue, pm25: 22, pm10: 42 }],
      observedAt: '2026-12-30T10:00:00.000Z',
      provider: 'Open-Meteo Air Quality',
      providerAttribution: 'Air quality modelled via Open-Meteo / Copernicus CAMS'
    },
    fetchedAt: '2026-12-30T10:00:00.000Z'
  };
}

test.describe('ATMOS End-to-End Verification', () => {
  test('renders landing hero, supports city search, theme toggle, and route navigation', async ({ page }) => {
    await page.route('**/api/v1/snapshot**', async (route) => {
      const url = route.request().url();
      if (url.includes('lat=19.07')) {
        await route.fulfill({ json: mockSnapshotPayload('Mumbai', 19.076, 72.8777, 168, 75) });
      } else {
        await route.fulfill({ json: mockSnapshotPayload('Pune', 18.5204, 73.8567, 42, 15) });
      }
    });

    await page.route('**/api/v1/locations/search**', async (route) => {
      await route.fulfill({
        json: {
          results: [
            {
              name: 'Mumbai',
              region: 'Maharashtra',
              country: 'India',
              lat: 19.076,
              lon: 72.8777,
              provider: 'Open-Meteo Geocoding'
            }
          ]
        }
      });
    });

    await page.route('**/api/v1/recommendations**', async (route) => {
      await route.fulfill({
        json: {
          location: { name: 'Pune', lat: 18.5204, lon: 73.8567, provider: 'Open-Meteo' },
          recommendations: [
            {
              id: 'rec-1',
              category: 'air',
              severity: 'info',
              title: 'Favourable air for outdoor movement',
              advice: 'Air quality is Good.',
              basis: 'CPCB: 42'
            }
          ],
          briefing: {
            generatedAt: '2026-12-30T10:00:00.000Z',
            locationName: 'Pune',
            headline: 'Partly Cloudy at 27°C with Good air quality',
            currentConditionsSummary: 'Currently 27°C.',
            expectedWeatherChanges: 'Stable afternoon.',
            airQualityOutlook: 'Indian CPCB NAQI is 42.',
            precautions: ['Favourable air'],
            recommendedOutdoorWindow: '16:00 – 17:00',
            disclaimer: 'Informational only.'
          },
          activities: [
            {
              activity: 'walking',
              label: 'Walking',
              score: 90,
              rating: 'Optimal',
              dataAvailability: 'complete',
              overriddenBySevereCondition: false,
              factors: [{ factor: 'aqi', label: 'Air quality', impact: 'positive', detail: '42 Good' }],
              reducedSuitabilityReasons: [],
              bestTimeWindow: '16:00 – 17:00',
              disclaimer: 'Informational only.'
            }
          ]
        }
      });
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ATMOS.' })).toBeVisible();
    await expect(page.getByText('Know your atmosphere.')).toBeVisible();
    await expect(page.getByText('42 AQI')).toBeVisible();

    // City search preserves original app capability
    const searchInput = page.getByPlaceholder('Search city, district, or area...');
    await searchInput.fill('Mumbai');
    await page.getByRole('button', { name: 'Search location' }).click();
    await expect(page.getByText('Mumbai').first()).toBeVisible();
    await expect(page.getByText('168 AQI')).toBeVisible();

    // Theme toggle works
    await page.getByRole('button', { name: 'Toggle light or dark theme' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Navigate to Forecast, Air Quality, Alerts, Settings
    await page.goto('/forecast');
    await expect(page.getByRole('heading', { name: /Forecast/i })).toBeVisible();

    await page.goto('/air-quality');
    await expect(page.getByRole('heading', { name: /Air Quality/i })).toBeVisible();

    await page.goto('/alerts');
    await expect(page.getByRole('heading', { name: /Smart Alerts/i })).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: /ATMOS Configuration/i })).toBeVisible();
  });

  test('detects granted GPS override and updates active location', async ({ browser }) => {
    const context = await browser.newContext({
      geolocation: { latitude: 28.6139, longitude: 77.209 },
      permissions: ['geolocation']
    });
    const page = await context.newPage();

    await page.route('**/api/v1/snapshot**', async (route) => {
      const url = route.request().url();
      if (url.includes('lat=28.6139')) {
        await route.fulfill({ json: mockSnapshotPayload('New Delhi', 28.6139, 77.209, 260, 10) });
      } else {
        await route.fulfill({ json: mockSnapshotPayload('Pune', 18.5204, 73.8567, 42, 15) });
      }
    });

    await page.goto('/');
    await expect(page.getByText('Live GPS active').first()).toBeVisible();
    await expect(page.getByText('New Delhi').first()).toBeVisible();
    await expect(page.getByText('260 AQI')).toBeVisible();

    await context.close();
  });

  test('supports reduced-motion preference and handles manual fallback cleanly', async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce'
    });
    const page = await context.newPage();

    await page.route('**/api/v1/snapshot**', async (route) => {
      await route.fulfill({ json: mockSnapshotPayload('Pune', 18.5204, 73.8567, 42, 15) });
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ATMOS.' })).toBeVisible();
    await expect(page.getByPlaceholder('Search city, district, or area...')).toBeVisible();

    await context.close();
  });
});
