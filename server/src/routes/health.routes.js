import { Router } from 'express';
import { LIMITS, SERVER_INFO } from '../config.js';
import { DEFAULT_EXPORT_DPI, EXPORT_DPI_OPTIONS, UPLOAD_LIMITS } from '@photoprint/shared';

/**
 * `GET /api/health`
 *
 * Reports what the API will and will not accept, so a caller can align its own
 * checks instead of discovering the ceiling by failing. It does not report the
 * scratch directory location, any filename, or anything about the images.
 *
 * @module server/routes/health
 */

export const healthRouter = Router();

healthRouter.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: SERVER_INFO.name,
    version: SERVER_INFO.version,
    limits: {
      maxBytesPerFile: LIMITS.maxBytesPerFile,
      maxFilesPerRequest: LIMITS.maxFilesPerRequest,
      maxSourcePixels: LIMITS.maxSourcePixels,
      processingTimeoutMs: LIMITS.processingTimeoutMs,
      scratchLifetimeMs: LIMITS.maxScratchAgeMs,
    },
    upload: {
      maxBytesPerFile: UPLOAD_LIMITS.maxBytesPerFile,
      maxFilesPerBatch: UPLOAD_LIMITS.maxFilesPerBatch,
    },
    print: {
      defaultDpi: DEFAULT_EXPORT_DPI,
      dpiOptions: EXPORT_DPI_OPTIONS,
    },
    time: new Date().toISOString(),
  });
});
