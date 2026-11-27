import cors from 'cors';
import express from 'express';
import { ALLOWED_ORIGINS, LIMITS } from './config.js';
import { createLimiters } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.routes.js';
import { createImagesRouter } from './routes/images.routes.js';
import { scratchRouter } from './routes/scratch.routes.js';
import { logRequestCompletion, newRequestId } from './utils/logger.js';

/**
 * Express application, assembled but not listening, so tests can drive it directly.
 *
 * Order matters: parse, then restrict origins, then tag the request for the log,
 * then routes, then the two handlers that turn anything unmatched or thrown into a
 * JSON problem.
 *
 * @module server/app
 */

export function createApp() {
  const app = express();
  const limiters = createLimiters();

  app.disable('x-powered-by');
  app.use(express.json({ limit: LIMITS.jsonBodyLimit }));
  app.use(
    cors({
      origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : false,
      methods: ['GET', 'POST', 'DELETE'],
      maxAge: 600,
    }),
  );
  app.use((req, res, next) => {
    req.id = newRequestId();
    req.startedAt = performance.now();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    logRequestCompletion(req, res, req.startedAt);
    next();
  });

  app.use('/api/health', healthRouter);
  app.use('/api/images', createImagesRouter(limiters));
  app.use('/api/scratch', scratchRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
