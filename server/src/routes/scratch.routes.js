import { rm, stat } from 'node:fs/promises';
import { Router } from 'express';
import { resolveResultPath } from '../utils/scratchFiles.js';
import { ApiError, ValidationError } from '../errors.js';

/**
 * Scratch results.
 *
 * A name here comes from the client, so it is validated before it is used: it must
 * be a bare `img-` token that resolves inside the scratch directory. Files are
 * served with `no-store` — a printed face should not end up in a shared cache —
 * and the sweep removes anything nobody fetched.
 *
 * @module server/routes/scratch
 */

export const scratchRouter = Router();

const EXPIRED = () => new ApiError('That reference has expired or never existed.', { status: 404, code: 'not_found' });

function isMissing(error) {
  return error?.code === 'ENOENT' || error?.code === 'ENOTDIR';
}

scratchRouter.get('/:name', async (req, res, next) => {
  let path;
  try {
    path = resolveResultPath(req.params.name);
  } catch (error) {
    next(error);
    return;
  }

  try {
    const info = await stat(path);
    if (!info.isFile()) throw new ValidationError('That reference is not a file.');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path, (error) => {
      if (error && !res.headersSent) next(EXPIRED());
    });
  } catch (error) {
    next(isMissing(error) ? EXPIRED() : error);
  }
});

scratchRouter.delete('/:name', async (req, res, next) => {
  try {
    await rm(resolveResultPath(req.params.name));
    res.status(204).end();
  } catch (error) {
    next(isMissing(error) ? EXPIRED() : error);
  }
});
