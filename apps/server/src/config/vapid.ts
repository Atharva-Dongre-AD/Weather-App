import webpush from 'web-push';
import { env } from './env.js';
import { logger } from './logger.js';

let vapidConfigured = false;

export function configureVapid(): boolean {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    try {
      webpush.setVapidDetails(
        env.VAPID_SUBJECT,
        env.VAPID_PUBLIC_KEY,
        env.VAPID_PRIVATE_KEY
      );
      vapidConfigured = true;
      return true;
    } catch (err) {
      logger.error({ err }, 'Invalid VAPID key configuration');
      vapidConfigured = false;
      return false;
    }
  }
  logger.warn('VAPID keys not configured; native web push delivery disabled until configured.');
  return false;
}

export function isVapidConfigured(): boolean {
  return vapidConfigured;
}

export function getPublicVapidKey(): string | null {
  return env.VAPID_PUBLIC_KEY || null;
}

export { webpush };
