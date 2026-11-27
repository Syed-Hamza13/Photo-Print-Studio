import { Router } from 'express';
import { LIMITS, SERVER_PROCESSING_ENABLED } from '../config.js';
import { inspectUpload, normaliseUpload } from '../services/imageProcessor.js';
import { acceptImages, removeUploadedParts } from '../middleware/upload.js';
import { ApiError } from '../errors.js';

/**
 * Image endpoints.
 *
 * `/inspect` answers one question: are these bytes a usable image, and at what
 * size? `/process` additionally bakes in EXIF rotation and writes a fetchable copy
 * that expires with the scratch sweep.
 *
 * Cleanup happens before the response is sent, not after: a client that gets a 200
 * must be able to look at the scratch directory and find no upload of theirs left
 * in it.
 *
 * @module server/routes/images
 */

function readOptions(body = {}) {
  const format = ['source', 'png', 'jpeg'].includes(body.format) ? body.format : 'source';
  const quality = Number.isFinite(Number(body.quality)) ? Number(body.quality) : undefined;
  return { format, quality };
}

/**
 * @param {{validate:import('express').RequestHandler,process:import('express').RequestHandler}} limiters
 * @returns {import('express').Router}
 */
export function createImagesRouter(limiters) {
  const router = Router();

  async function run(files, work) {
    const results = [];
    for (const [index, file] of files.entries()) {
      // Sequential: each job decodes a whole image, so one at a time bounds memory.
      // eslint-disable-next-line no-await-in-loop
      results.push({ index, ...(await work(file, index)) });
    }
    return results;
  }

  router.post('/inspect', limiters.validate, acceptImages, async (req, res, next) => {
    const files = req.files ?? [];
    let payload;
    try {
      const results = await run(files, (file) =>
        inspectUpload({ path: file.path, name: file.originalname, size: file.size }),
      );
      payload = {
        checked: results.length,
        refusedByType: req.rejectedUploads ?? 0,
        maxBytesPerFile: LIMITS.maxBytesPerFile,
        results,
      };
    } catch (error) {
      await removeUploadedParts(files);
      next(error);
      return;
    }

    await removeUploadedParts(files);
    res.json(payload);
  });

  router.post('/process', limiters.process, acceptImages, async (req, res, next) => {
    const files = req.files ?? [];

    if (!SERVER_PROCESSING_ENABLED) {
      await removeUploadedParts(files);
      next(new ApiError('Server-side processing is disabled on this instance.', { status: 503, code: 'disabled' }));
      return;
    }

    const options = readOptions(req.body);
    let results;
    try {
      results = await run(files, (file, index) =>
        normaliseUpload({ path: file.path, ...options }).then((processed) => ({
          ...processed,
          index,
          expiresAt: new Date(Date.now() + LIMITS.maxScratchAgeMs).toISOString(),
        })),
      );
    } catch (error) {
      await removeUploadedParts(files);
      next(error);
      return;
    }

    await removeUploadedParts(files);
    res.json({
      processed: results.length,
      refusedByType: req.rejectedUploads ?? 0,
      results,
    });
  });

  return router;
}
