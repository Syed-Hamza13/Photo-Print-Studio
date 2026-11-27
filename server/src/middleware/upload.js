import multer from 'multer';
import { SUPPORTED_MIME_TYPES } from '@photoprint/shared';
import { LIMITS, TEMP_DIR } from '../config.js';
import { ensureScratchDir, newUploadName, removeScratchFile } from '../utils/scratchFiles.js';
import { ValidationError } from '../errors.js';
import { logger } from '../utils/logger.js';

/**
 * Multipart intake.
 *
 * Two rules matter here. A stored file never carries a client-chosen name — the
 * name comes from `newUploadName`, so a filename like `../../windows/x` becomes an
 * opaque random token before it reaches the disk. And the declared MIME type is
 * only a cheap first gate: what the bytes decode as is the authority, decided in
 * `services/imageProcessor`.
 *
 * @module server/middleware/upload
 */

const IGNORED_DECLARED_TYPES = new Set(['', 'application/octet-stream']);

const storage = multer.diskStorage({
  destination: (req, file, done) => {
    ensureScratchDir().then(() => done(null, TEMP_DIR), done);
  },
  filename: (req, file, done) => {
    done(null, newUploadName().name);
  },
});

const multerInstance = multer({
  storage,
  limits: {
    fileSize: LIMITS.maxBytesPerFile,
    files: LIMITS.maxFilesPerRequest,
    fields: 10,
    parts: LIMITS.maxFilesPerRequest + 1,
  },
  fileFilter: (req, file, done) => {
    const declared = String(file.mimetype ?? '').toLowerCase();
    if (IGNORED_DECLARED_TYPES.has(declared) || SUPPORTED_MIME_TYPES[declared]) {
      done(null, true);
      return;
    }
    req.rejectedUploads = (req.rejectedUploads ?? 0) + 1;
    done(null, false);
  },
});

/**
 * Multer leaves already-written parts on disk when it aborts mid-request, so the
 * route always calls this in a finally block.
 *
 * @param {Array<{path:string}>} files
 * @returns {Promise<void>}
 */
export async function removeUploadedParts(files = []) {
  const paths = files.map((file) => file?.path).filter(Boolean);
  if (!paths.length) return;
  const results = await Promise.all(paths.map((path) => removeScratchFile(path)));
  const missing = results.filter((ok) => !ok).length;
  if (missing) logger.warn('upload cleanup incomplete', { attempted: paths.length, missing });
}

/**
 * Streams the `files` field into scratch storage, then hands control back.
 * @param {{files?:Array<{path:string}>}} req
 * @param {import('express').Response} res
 * @param {(error?: unknown) => void} next
 */
export function acceptImages(req, res, next) {
  const handler = multerInstance.array('files', LIMITS.maxFilesPerRequest);
  handler(req, res, async (error) => {
    if (error) {
      await removeUploadedParts(req.files);
      next(error);
      return;
    }
    if (!req.files?.length) {
      next(new ValidationError('Attach at least one image in the "files" field.'));
      return;
    }
    next();
  });
}
