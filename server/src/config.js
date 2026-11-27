import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UPLOAD_LIMITS } from '@photoprint/shared';

/**
 * Server configuration. The API is optional — the editor works entirely in the
 * browser — so anything that touches disk here is deliberately confined to a
 * scratch directory with a hard lifetime.
 *
 * @module server/config
 */

export const SERVER_INFO = Object.freeze({
  name: 'photoprint-server',
  version: '1.0.0',
});

export const PORT = Number(process.env.PHOTOPRINT_PORT ?? 8787);
export const HOST = process.env.PHOTOPRINT_HOST ?? '127.0.0.1';

/** Origins allowed to call the API. Defaults to the Vite dev server only. */
export const ALLOWED_ORIGINS = (process.env.PHOTOPRINT_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const TEMP_DIR = process.env.PHOTOPRINT_TMP ?? join(tmpdir(), 'photoprint-processed');

export const LIMITS = Object.freeze({
  /** Multer refuses anything larger before it is buffered. */
  maxBytesPerFile: UPLOAD_LIMITS.maxBytesPerFile,
  maxFilesPerRequest: UPLOAD_LIMITS.maxFilesPerBatch,
  maxSourcePixels: UPLOAD_LIMITS.maxSourcePixels,
  /** A request that outlives this is aborted and its scratch files are removed. */
  processingTimeoutMs: Number(process.env.PHOTOPRINT_TIMEOUT_MS ?? 30_000),
  /** Anything older than this in TEMP_DIR is presumed orphaned. */
  maxScratchAgeMs: 5 * 60_000,
  jsonBodyLimit: '256kb',
});

export const RATE_LIMITS = Object.freeze({
  /** Per IP: generous for a photo studio, tight enough to stop a script. */
  process: { windowMs: 60_000, limit: 30 },
  validate: { windowMs: 60_000, limit: 120 },
});

/** Off by default: the browser pipeline is the primary path. */
export const SERVER_PROCESSING_ENABLED = process.env.PHOTOPRINT_ENABLE_PROCESSING !== 'false';
