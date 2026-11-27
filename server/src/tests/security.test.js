import { writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { UPLOAD_LIMITS } from '@photoprint/shared';
import { loadServer } from './helpers.js';

/**
 * Part 14 of the specification as executable checks: nothing a client sends
 * decides where bytes land, nothing outlives its lifetime, and no message leaks a
 * path or a photograph.
 */

describe('server security rules', () => {
  let srv;

  beforeAll(async () => {
    srv = await loadServer();
  });

  afterEach(async () => {
    const { readdir, rm } = await import('node:fs/promises');
    const entries = await readdir(srv.dir).catch(() => []);
    await Promise.all(entries.map((name) => rm(join(srv.dir, name), { force: true })));
  });

  afterAll(async () => {
    await srv.dispose();
  });

  describe('scratch names', () => {
    it('accepts a bare token and rejects anything shaped like a path', () => {
      const ok = srv.scratch.newUploadName().name;
      expect(srv.scratch.resolveScratchPath(ok)).toBe(join(srv.dir, ok));

      const rejected = [
        '',
        '.',
        '..',
        '../../etc/passwd',
        '..\\..\\windows\\system32',
        '/',
        'a/b.png',
        'a\\b.png',
        'C:\\Photos\\me.jpg',
        'img-1.png\u0000.png',
        '  spaced  ',
        encodeURIComponent('../secret'),
        '..%2F..%2Fconfig.js',
        'IMG-ABC123-0000000000000000.PNG',
        'img-abc123.png',
        'notes.txt',
      ];

      for (const name of rejected) {
        expect(() => srv.scratch.resolveScratchPath(name), name).toThrow(srv.errors.PathTraversalError);
      }
    });

    it('refuses an upload part on the result route', () => {
      expect(() => srv.scratch.resolveResultPath(srv.scratch.newUploadName().name)).toThrow(
        srv.errors.PathTraversalError,
      );
      const result = srv.scratch.newResultName('image/png');
      expect(srv.scratch.resolveResultPath(result.name)).toBe(join(srv.dir, result.name));
    });

    it('derives names from entropy, never from the upload', () => {
      const seen = new Set();
      for (let i = 0; i < 400; i += 1) {
        const name = srv.scratch.newUploadName().name;
        expect(name).toMatch(/^up-[0-9a-z]+-[0-9a-f]{16}$/);
        expect(name).not.toMatch(/passport|jpg|png|\./);
        seen.add(name);
      }
      expect(seen.size).toBe(400);

      const result = srv.scratch.newResultName('image/png');
      expect(result.name).toMatch(/^img-[0-9a-z]+-[0-9a-f]{16}\.png$/);
    });

    it('maps only supported types to an extension', () => {
      expect(srv.scratch.extensionForMime('image/jpeg')).toBe('jpg');
      expect(srv.scratch.extensionForMime('image/PNG')).toBe('png');
      expect(() => srv.scratch.extensionForMime('image/tiff')).toThrow(srv.errors.UnsupportedMediaTypeError);
      expect(() => srv.scratch.extensionForMime('application/x-msdownload')).toThrow(
        srv.errors.UnsupportedMediaTypeError,
      );
    });
  });

  describe('scratch lifetime', () => {
    it('sweeps expired scratch files and leaves everything else', async () => {
      const staleUpload = join(srv.dir, srv.scratch.newUploadName().name);
      const staleResult = join(srv.dir, srv.scratch.newResultName('image/png').name);
      const fresh = join(srv.dir, srv.scratch.newResultName('image/png').name);
      const unrelated = join(srv.dir, 'notes.txt');

      for (const path of [staleUpload, staleResult, fresh, unrelated]) {
        // eslint-disable-next-line no-await-in-loop
        await writeFile(path, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      }

      const past = new Date(Date.now() - srv.config.LIMITS.maxScratchAgeMs - 60_000);
      for (const path of [staleUpload, staleResult, unrelated]) {
        // eslint-disable-next-line no-await-in-loop
        await utimes(path, past, past);
      }

      const removed = await srv.scratch.sweepScratchDir(srv.config.LIMITS.maxScratchAgeMs);
      expect(removed).toBe(2);

      const { readdir } = await import('node:fs/promises');
      const remaining = await readdir(srv.dir);
      expect(remaining).toContain(fresh.split(/[\\/]/).pop());
      expect(remaining).toContain('notes.txt');
      expect(remaining).not.toContain(staleUpload.split(/[\\/]/).pop());
      expect(remaining).not.toContain(staleResult.split(/[\\/]/).pop());
    });
  });

  describe('limits and errors', () => {
    it('borrows the shared upload ceilings instead of inventing its own', () => {
      expect(srv.config.LIMITS.maxBytesPerFile).toBe(UPLOAD_LIMITS.maxBytesPerFile);
      expect(srv.config.LIMITS.maxFilesPerRequest).toBe(UPLOAD_LIMITS.maxFilesPerBatch);
      expect(srv.config.LIMITS.maxSourcePixels).toBe(UPLOAD_LIMITS.maxSourcePixels);
      expect(srv.config.LIMITS.processingTimeoutMs).toBeGreaterThan(0);
      expect(srv.config.RATE_LIMITS.validate.limit).toBeGreaterThan(srv.config.RATE_LIMITS.process.limit);
    });

    it('keeps error payloads to a code and a message', () => {
      const error = new srv.errors.ValidationError('Too small.');
      expect(error.status).toBe(400);
      expect(error.toJSON()).toEqual({ error: { code: 'validation_failed', message: 'Too small.', details: undefined } });

      const cases = [
        [new srv.errors.PayloadTooLargeError(), 413],
        [new srv.errors.UnsupportedMediaTypeError(), 415],
        [new srv.errors.ProcessingTimeoutError(), 504],
        [new srv.errors.PathTraversalError(), 400],
      ];
      for (const [instance, status] of cases) expect(instance.status).toBe(status);
    });
  });
});
