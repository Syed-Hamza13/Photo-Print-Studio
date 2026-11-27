import { randomBytes } from 'node:crypto';

/**
 * Structured request logging.
 *
 * Deliberately narrow: a line records an id, a method, a route, a status, a byte
 * count and a duration. Never the photograph, never its bytes, never a filename a
 * person typed, never a filesystem path holding their image. A log file must be
 * safe to email to a colleague.
 *
 * @module server/utils/logger
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[process.env.PHOTOPRINT_LOG_LEVEL ?? 'info'] ?? LEVELS.info;

function emit(level, message, fields) {
  if (LEVELS[level] < threshold) return;
  const detail = fields && Object.keys(fields).length ? ` ${JSON.stringify(fields)}` : '';
  console.log(`${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}${detail}`);
}

export const logger = {
  debug: (message, fields) => emit('debug', message, fields),
  info: (message, fields) => emit('info', message, fields),
  warn: (message, fields) => emit('warn', message, fields),
  error: (message, fields) => emit('error', message, fields),
};

/** Short, non-guessable id used to tie lines for one request together. */
export function newRequestId() {
  return randomBytes(6).toString('hex');
}

/**
 * Wraps a `res` so the finish event can report size without touching the body.
 * @param {{method:string,url:string}} req
 * @param {{statusCode:number,once:(event:string,listener:()=>void)=>void}} res
 * @param {number} startedAt
 */
export function logRequestCompletion(req, res, startedAt) {
  res.once('finish', () => {
    const route = req.route ? `${req.baseUrl}${req.route.path}` : req.url;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    emit(level, 'request', {
      id: req.id,
      method: req.method,
      route,
      status: res.statusCode,
      ms: Math.round(performance.now() - startedAt),
      bytes: res.getHeader('content-length') ?? 0,
    });
  });
}
