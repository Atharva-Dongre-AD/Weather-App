import { Router } from 'express';
import mongoose from 'mongoose';
import {
  clearNotifications,
  deleteDeviceData,
  deleteNotification,
  getNotifications,
  getPreferences,
  getVapidKey,
  markAllNotificationsRead,
  markNotificationRead,
  registerDevice,
  sendTestPush,
  subscribePush,
  unsubscribePush,
  updateDeviceLocation,
  updatePreferences
} from '../controllers/deviceController.js';
import {
  getAirQuality,
  getCurrentWeather,
  getFullSnapshot,
  getMapGridSamples,
  getRecommendations,
  getWeatherForecast,
  reverseGeocode,
  searchLocations
} from '../controllers/environmentalController.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { apiRateLimiter, writeRateLimiter } from '../middleware/rateLimiter.js';

export const v1Router = Router();

v1Router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'atmos-api',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Environmental & Geocoding endpoints
v1Router.get('/weather/current', apiRateLimiter, getCurrentWeather);
v1Router.get('/weather/forecast', apiRateLimiter, getWeatherForecast);
v1Router.get('/air-quality', apiRateLimiter, getAirQuality);
v1Router.get('/snapshot', apiRateLimiter, getFullSnapshot);
v1Router.get('/map/grid', apiRateLimiter, getMapGridSamples);
v1Router.get('/locations/search', apiRateLimiter, searchLocations);
v1Router.get('/locations/reverse', apiRateLimiter, reverseGeocode);
v1Router.get('/recommendations', apiRateLimiter, getRecommendations);

// Device registration & location
v1Router.post('/devices/register', writeRateLimiter, registerDevice);
v1Router.put('/devices/location', writeRateLimiter, requireDeviceAuth, updateDeviceLocation);
v1Router.delete('/devices/me', writeRateLimiter, requireDeviceAuth, deleteDeviceData);

// Preferences
v1Router.get('/preferences', apiRateLimiter, requireDeviceAuth, getPreferences);
v1Router.put('/preferences', writeRateLimiter, requireDeviceAuth, updatePreferences);

// Native Web Push
v1Router.get('/push/vapid-public-key', getVapidKey);
v1Router.post('/push/subscribe', writeRateLimiter, requireDeviceAuth, subscribePush);
v1Router.delete('/push/unsubscribe', writeRateLimiter, requireDeviceAuth, unsubscribePush);
v1Router.post('/push/test', writeRateLimiter, requireDeviceAuth, sendTestPush);

// Notification history
v1Router.get('/notifications', apiRateLimiter, requireDeviceAuth, getNotifications);
v1Router.patch('/notifications/read-all', writeRateLimiter, requireDeviceAuth, markAllNotificationsRead);
v1Router.patch('/notifications/:id/read', writeRateLimiter, requireDeviceAuth, markNotificationRead);
v1Router.delete('/notifications/:id', writeRateLimiter, requireDeviceAuth, deleteNotification);
v1Router.delete('/notifications', writeRateLimiter, requireDeviceAuth, clearNotifications);
