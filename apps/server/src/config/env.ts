import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load root .env if present, then local .env
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/atmos'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  DEVICE_TOKEN_SECRET: z
    .string()
    .min(16)
    .default('atmos-dev-secret-change-in-production-64chars'),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:alerts@atmos.example.com'),
  OPENWEATHER_API_KEY: z.string().optional().default(''),
  GEOCODING_USER_AGENT: z
    .string()
    .default('ATMOS-Environmental-Companion/1.0 (https://github.com/Atharva-Dongre-AD/Weather-App)'),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(30_000).default(300_000),
  LOCATION_CLUSTER_PRECISION: z.coerce.number().int().min(1).max(3).default(2)
});

export const env = envSchema.parse(process.env);
