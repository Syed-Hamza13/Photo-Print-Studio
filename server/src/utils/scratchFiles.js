import { randomBytes } from 'node:crypto';
import { mkdir, open, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { PathTraversalError, UnsupportedMediaTypeError } from '../errors.js';
import { LIMITS, TEMP_DIR } from '../config.js';

/**
 * Scratch-file handling.
 *
 * Nothing a client uploads keeps its client-chosen name, and nothing survives the
 * request unless it was deliberately published as a result. Names come from
 * `crypto.randomBytes`, so a caller cannot steer a write outside the scratch
 * directory or collide with another request — and a name that arrives back on a
 * read is validated before it touches the filesystem.
 *
 * @module server/utils/scratchFiles
 */

const EXTENSION_BY_MIME = Object.freeze({
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});

/** `up-` = an upload part, removed as soon as it is processed. `img-` = a result. */
const SCRATCH_PREFIX = /^(?:up|img)-/;

/**
 * Allow-list, not deny-list: a usable reference has to look exactly like something
 * this module generated, so no encoded traversal, drive letter, separator or
 * surprise survives the check without the check having to name it.
 */
const UPLOAD_PATTERN = /^up-[0-9a-z]+-[0-9a-f]{16}$/;
const RESULT_PATTERN = /^img-[0-9a-z]+-[0-9a-f]{16}\.(?:jpg|png|webp)$/;

/** @returns {string} an extension that matches the detected type, never the upload name */
export function extensionForMime(mime) {
  const extension = EXTENSION_BY_MIME[String(mime ?? '').toLowerCase()];
  if (!extension) throw new UnsupportedMediaTypeError(`Refused "${mime ?? 'unknown'}": not a supported image type.`);
  return extension;
}

function uniqueName(prefix, extension = '') {
  const suffix = randomBytes(8).toString('hex');
  return `${prefix}-${Date.now().toString(36)}-${suffix}${extension ? `.${extension}` : ''}`;
}

/** @returns {{name:string,path:string}} an unused path for an upload part */
export function newUploadName() {
  const name = uniqueName('up');
  return { name, path: join(TEMP_DIR, name) };
}

/**
 * @param {string} mime detected image type of the processed result
 * @returns {{name:string,path:string}}
 */
export function newResultName(mime) {
  const name = uniqueName('img', extensionForMime(mime));
  return { name, path: join(TEMP_DIR, name) };
}

/**
 * Confirms a caller-supplied name is a bare file inside TEMP_DIR and returns its
 * absolute path.
 *
 * @param {string} name
 * @returns {string} absolute path
 */
export function resolveScratchPath(name) {
  const base = String(name ?? '');
  if (!UPLOAD_PATTERN.test(base) && !RESULT_PATTERN.test(base)) throw new PathTraversalError();

  const candidate = resolve(TEMP_DIR, base);
  if (dirname(candidate) !== resolve(TEMP_DIR)) throw new PathTraversalError();
  return candidate;
}

export async function ensureScratchDir() {
  await mkdir(TEMP_DIR, { recursive: true });
  return TEMP_DIR;
}

/**
 * Path for a name that must be a published result, not merely a well-formed name.
 * @param {string} name
 * @returns {string} absolute path
 */
export function resolveResultPath(name) {
  const base = String(name ?? '');
  if (!RESULT_PATTERN.test(base)) throw new PathTraversalError();
  return resolveScratchPath(base);
}

/**
 * Reserves a result file with `wx` so two concurrent requests can never write to
 * the same path, and hands the path to the encoder.
 * @param {string} mime
 * @returns {Promise<{name:string,path:string}>}
 */
export async function createResultFile(mime) {
  await ensureScratchDir();
  const entry = newResultName(mime);
  const handle = await open(entry.path, 'wx');
  await handle.close();
  return entry;
}

/** @returns {Promise<boolean>} false when the file was already gone */
export async function removeScratchFile(path) {
  if (!path) return false;
  try {
    await rm(path, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Deletes scratch files older than `maxAgeMs`. Started on boot and on an interval,
 * so a crash mid-request cannot leave photographs on disk indefinitely.
 *
 * @returns {Promise<number>} files removed
 */
export async function sweepScratchDir(maxAgeMs = LIMITS.maxScratchAgeMs) {
  let entries;
  try {
    entries = await readdir(TEMP_DIR);
  } catch {
    return 0;
  }

  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;
  for (const name of entries) {
    if (!SCRATCH_PREFIX.test(name)) continue;
    const path = join(TEMP_DIR, name);
    try {
      // eslint-disable-next-line no-await-in-loop
      const info = await stat(path);
      if (!info.isFile()) continue;
      if (info.mtimeMs < cutoff) {
        // eslint-disable-next-line no-await-in-loop
        await rm(path, { force: true });
        removed += 1;
      }
    } catch {
      // Already gone, or not ours to touch.
    }
  }
  return removed;
}

/** @returns {NodeJS.Timeout} keep-alive timer, so the caller can clear it */
export function startScratchSweeper(intervalMs = 60_000) {
  const timer = setInterval(() => {
    sweepScratchDir().catch(() => {});
  }, intervalMs);
  timer.unref?.();
  return timer;
}
