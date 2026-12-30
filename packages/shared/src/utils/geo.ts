import type { Coordinates } from '../types/environmental.js';

const EARTH_RADIUS_METERS = 6371000;

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle distance in metres between two WGS84 coordinates using the Haversine formula.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_METERS * c;
}

export interface SignificantMoveOptions {
  thresholdMeters?: number;
  minIntervalMs?: number;
  maxAcceptableAccuracyMeters?: number;
}

export interface SignificantMoveResult {
  shouldRefresh: boolean;
  distanceMeters: number;
  reason:
    | 'initial_fix'
    | 'low_accuracy_ignored'
    | 'cooldown_active'
    | 'below_distance_threshold'
    | 'significant_move';
}

/**
 * Evaluates whether a new GPS fix warrants an environmental data refresh without spamming APIs.
 */
export function evaluateSignificantMove(
  previous: Coordinates | null,
  next: Coordinates,
  options: SignificantMoveOptions = {}
): SignificantMoveResult {
  const thresholdMeters = options.thresholdMeters ?? 500;
  const minIntervalMs = options.minIntervalMs ?? 60_000;
  const maxAcceptableAccuracyMeters = options.maxAcceptableAccuracyMeters ?? 2500;

  if (
    typeof next.accuracy === 'number' &&
    next.accuracy > maxAcceptableAccuracyMeters
  ) {
    return {
      shouldRefresh: false,
      distanceMeters: previous ? haversineDistanceMeters(previous, next) : 0,
      reason: 'low_accuracy_ignored'
    };
  }

  if (!previous) {
    return {
      shouldRefresh: true,
      distanceMeters: 0,
      reason: 'initial_fix'
    };
  }

  const distanceMeters = haversineDistanceMeters(previous, next);

  if (previous.timestamp && next.timestamp) {
    const prevMs = Date.parse(previous.timestamp);
    const nextMs = Date.parse(next.timestamp);
    if (!Number.isNaN(prevMs) && !Number.isNaN(nextMs) && nextMs - prevMs < minIntervalMs) {
      return {
        shouldRefresh: false,
        distanceMeters,
        reason: 'cooldown_active'
      };
    }
  }

  if (distanceMeters < thresholdMeters) {
    return {
      shouldRefresh: false,
      distanceMeters,
      reason: 'below_distance_threshold'
    };
  }

  return {
    shouldRefresh: true,
    distanceMeters,
    reason: 'significant_move'
  };
}

/**
 * Rounds coordinates to group nearby background-monitored devices (~1.1 km at precision 2).
 */
export function clusterCoordinatesKey(lat: number, lon: number, precision = 2): string {
  const factor = Math.pow(10, precision);
  const rLat = (Math.round(lat * factor) / factor).toFixed(precision);
  const rLon = (Math.round(lon * factor) / factor).toFixed(precision);
  return `${rLat},${rLon}`;
}

export function formatCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}
