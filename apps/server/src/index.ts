import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis, getRedisClient } from './config/redis.js';
import { configureVapid } from './config/vapid.js';
import {
  createMonitoringQueue,
  scheduleRecurringMonitoring
} from './jobs/monitoringQueue.js';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  configureVapid();

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.connect();
    } catch (err) {
      logger.warn({ err }, 'Redis initial connect warning; continuing with fallback cache');
    }
  }

  let queue: ReturnType<typeof createMonitoringQueue> | null = null;
  try {
    queue = createMonitoringQueue();
    await scheduleRecurringMonitoring(queue);
  } catch (err) {
    logger.warn({ err }, 'Could not schedule BullMQ monitoring queue');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'ATMOS API server listening');
  });

  const shutdown = async (): Promise<void> => {
    logger.info('Shutting down ATMOS API server...');
    server.close();
    if (queue) await queue.close();
    await closeRedis();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal server startup error');
  process.exit(1);
});
