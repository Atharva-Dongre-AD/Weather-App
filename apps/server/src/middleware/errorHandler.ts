import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { ProviderError } from '../providers/interfaces.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid request parameters.',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message
      }))
    });
    return;
  }

  if (err instanceof ProviderError) {
    const status = err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 502;
    res.status(status).json({
      error: 'PROVIDER_ERROR',
      provider: err.provider,
      message: err.message
    });
    return;
  }

  logger.error({ err }, 'Unhandled API error');
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred while processing your request.'
  });
}
