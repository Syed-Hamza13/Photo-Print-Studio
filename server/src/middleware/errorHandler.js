import multer from 'multer';
import { ApiError } from '../errors.js';
import { logger } from '../utils/logger.js';

/**
 * Turns any thrown error into a JSON problem and nothing else.
 *
 * The response body carries a code and a message a caller can act on. It never
 * carries a stack, a filesystem path, or anything about the photograph itself —
 * the same rule the logger follows.
 *
 * @module server/middleware/errorHandler
 */

const MULTER_MESSAGES = Object.freeze({
  LIMIT_FILE_SIZE: 'One file is larger than the accepted limit.',
  LIMIT_FILE_COUNT: 'Too many files in one request.',
  LIMIT_UNEXPECTED_FILE: 'Unexpected form field; send images under "files".',
  LIMIT_PART_COUNT: 'Too many parts in this request.',
  LIMIT_FIELD_VALUE: 'A form field value is too long.',
  LIMIT_FIELD_COUNT: 'Too many form fields.',
  LIMIT_OVERFLOWED_DATA: 'The request body overflowed its limit.',
});

function describe(error) {
  if (error instanceof ApiError) {
    return { status: error.status, code: error.code, message: error.message, details: error.details };
  }

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return {
      status: tooLarge ? 413 : 400,
      code: error.code.toLowerCase(),
      message: MULTER_MESSAGES[error.code] ?? 'The upload could not be read.',
    };
  }

  if (error?.type === 'entity.too.large') {
    return { status: 413, code: 'payload_too_large', message: 'The request body is too large.' };
  }
  if (error?.type === 'entity.parse.failed') {
    return { status: 400, code: 'malformed_json', message: 'The request body is not valid JSON.' };
  }

  return { status: 500, code: 'internal', message: 'The server could not complete this request.' };
}

/**
 * Four parameters is how Express recognises error middleware; `next` is unused
 * because every failure is terminal here.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  const { status, code, message, details } = describe(error);

  const fields = { id: req.id, status, code, ms: Math.round(performance.now() - (req.startedAt ?? performance.now())) };
  if (status >= 500) logger.error('request failed', { ...fields, message: error?.message?.slice(0, 200) });
  else logger.warn('request rejected', fields);

  if (res.headersSent) return;
  res.status(status).json({ error: { code, message, details } });
}

/** 404 for any unmatched route, in the same shape as every other error. */
export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint.' } });
}
