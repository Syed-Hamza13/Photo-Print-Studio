import { rateLimit } from 'express-rate-limit';
import { RATE_LIMITS } from '../config.js';

/**
 * Per-IP limits for the endpoints that cost CPU.
 *
 * The API is not authenticated by design, so the only abuse control on a
 * decode-heavy route is how often one address may call it. Payload and pixel
 * ceilings do the rest; these stop a script from filling the scratch directory.
 *
 * Built per application rather than at module load: a limiter holds its counters
 * inside itself, so a shared instance would make every server in the process share
 * one budget.
 *
 * @module server/middleware/rateLimit
 */

function limiter({ windowMs, limit }, name) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'rate_limited',
          message: `Too many ${name} requests. Try again in under a minute.`,
          details: { windowMs, limit },
        },
      });
    },
  });
}

/** @returns {{process:import('express').RequestHandler,validate:import('express').RequestHandler}} */
export function createLimiters() {
  return {
    process: limiter(RATE_LIMITS.process, 'processing'),
    validate: limiter(RATE_LIMITS.validate, 'validation'),
  };
}
