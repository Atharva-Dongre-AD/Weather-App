import type { NextFunction, Request, Response } from 'express';
import {
  cityQuerySchema,
  coordinatesSchema,
  evaluateAllActivities,
  generateDailyBriefing,
  generateRecommendations,
  weatherQuerySchema,
  type AqiStandard
} from '@atmos/shared';
import { environmentalService } from '../services/environmentalService.js';

export async function getCurrentWeather(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = weatherQuerySchema.parse(req.query);
    const location = await environmentalService.resolveLocationInput(query);
    const { current, cached } = await environmentalService.getWeatherAndForecast(
      location.lat,
      location.lon
    );
    res.json({ location, current, cached });
  } catch (err) {
    next(err);
  }
}

export async function getWeatherForecast(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = weatherQuerySchema.parse(req.query);
    const location = await environmentalService.resolveLocationInput(query);
    const { forecast, cached } = await environmentalService.getWeatherAndForecast(
      location.lat,
      location.lon
    );
    res.json({ location, forecast, cached });
  } catch (err) {
    next(err);
  }
}

export async function getAirQuality(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = weatherQuerySchema.parse(req.query);
    const location = await environmentalService.resolveLocationInput(query);
    const { airQuality, cached } = await environmentalService.getAirQuality(
      location.lat,
      location.lon,
      (query.aqiStandard as AqiStandard | undefined) ?? 'CPCB_IN'
    );
    res.json({ location, airQuality, cached });
  } catch (err) {
    next(err);
  }
}

export async function getFullSnapshot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = weatherQuerySchema.parse(req.query);
    const snapshot = await environmentalService.getEnvironmentalSnapshot({
      lat: query.lat,
      lon: query.lon,
      city: query.city,
      aqiStandard: query.aqiStandard
    });
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

export async function searchLocations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { q, limit } = cityQuerySchema.parse(req.query);
    const results = await environmentalService.searchLocations(q, limit);
    res.json({ results });
  } catch (err) {
    next(err);
  }
}

export async function reverseGeocode(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { lat, lon } = coordinatesSchema.parse(req.query);
    const location = await environmentalService.reverseGeocode(lat, lon);
    res.json({ location });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = weatherQuerySchema.parse(req.query);
    const snapshot = await environmentalService.getEnvironmentalSnapshot({
      lat: query.lat,
      lon: query.lon,
      city: query.city,
      aqiStandard: query.aqiStandard
    });

    const recommendations = generateRecommendations(
      snapshot.weather,
      snapshot.forecast,
      snapshot.airQuality
    );
    const briefing = generateDailyBriefing(snapshot);
    const activities = evaluateAllActivities(
      snapshot.weather,
      snapshot.forecast,
      snapshot.airQuality
    );

    res.json({
      location: snapshot.location,
      recommendations,
      briefing,
      activities
    });
  } catch (err) {
    next(err);
  }
}

export async function getMapGridSamples(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const coords = coordinatesSchema.parse(req.query);
    const standard =
      typeof req.query.aqiStandard === 'string' &&
      ['CPCB_IN', 'US_EPA', 'OWM_INDEX_1_5'].includes(req.query.aqiStandard)
        ? (req.query.aqiStandard as AqiStandard)
        : 'CPCB_IN';

    const points = await environmentalService.getRegionalGridSamples(
      coords.lat,
      coords.lon,
      standard
    );

    res.json({
      points,
      attribution: 'Modelled grid observations via Open-Meteo & Copernicus CAMS'
    });
  } catch (err) {
    next(err);
  }
}
