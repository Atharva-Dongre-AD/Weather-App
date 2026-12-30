import { Worker } from 'bullmq';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { configureVapid } from '../config/vapid.js';
import { closeRedis } from '../config/redis.js';
import {
  MONITORING_QUEUE_NAME,
  runMonitoringCycle
} from '../jobs/monitoringQueue.js';

async function startWorker(): Promise<void> {
  await connectDatabase();
  configureVapid();

  const worker = new Worker(
    MONITORING_QUEUE_NAME,
    async () => {
      const summary = await runMonitoringCycle();
      logger.info(summary, 'Completed background monitoring cycle');
      return summary;
    },
    {
      connection: { url: env.REDIS_URL },
      concurrency: 2
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Monitoring worker job failed');
  });

  logger.info('ATMOS background monitoring worker started');

  const shutdown = async (): Promise<void> => {
    logger.info('Shutting down ATMOS monitoring worker...');
    await worker.close();
    await closeRedis();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  logger.error({ err }, 'Fatal worker startup error');
  process.exit(1);
});
