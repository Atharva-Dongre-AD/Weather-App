import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

let redisClient: Redis | null = null;
const memoryFallback = new Map<string, { value: string; expiresAt: number }>();

export function getRedisClient(): Redis | null {
  if (env.NODE_ENV === 'test') {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times: number) {
        if (times > 5) return null;
        return Math.min(times * 250, 2000);
      }
    });
    redisClient.on('error', (err: Error) => {
      logger.warn({ err: err.message }, 'Redis connection warning');
    });
  }
  return redisClient;
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    try {
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      // fall through to memory fallback
    }
  }
  const mem = memoryFallback.get(key);
  if (mem && mem.expiresAt > Date.now()) {
    return JSON.parse(mem.value) as T;
  }
  memoryFallback.delete(key);
  return null;
}

export async function setCachedJson<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  memoryFallback.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000
  });

  const client = getRedisClient();
  if (client && client.status === 'ready') {
    try {
      await client.set(key, serialized, 'EX', ttlSeconds);
    } catch {
      // memory fallback already updated
    }
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
