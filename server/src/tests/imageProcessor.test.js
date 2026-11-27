import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadServer } from './helpers.js';

/**
 * The decode contract: what the API says about a file must be what a real decoder
 * found in it, including the two things that quietly break prints — EXIF rotation
 * and lost transparency.
 */

describe('server image processor', () => {
  let srv;

  beforeAll(async () => {
    srv = await loadServer();
  });

  afterAll(async () => {
    await srv.dispose();
  });

  async function file(name, buffer) {
    const path = join(srv.dir, name);
    await writeFile(path, buffer);
    return path;
  }

  const pngWithAlpha = () =>
    sharp({
      create: { width: 120, height: 90, channels: 4, background: { r: 200, g: 40, b: 40, alpha: 0.5 } },
    })
      .png()
      .toBuffer();

  const jpeg = (width = 640, height = 480) =>
    sharp({ create: { width, height, channels: 3, background: '#8899aa' } })
      .jpeg()
      .toBuffer();

  it('reports the format and pixel size a decoder found', async () => {
    const alpha = await srv.processor.probeImage(await pngWithAlpha());
    expect(alpha).toMatchObject({ mime: 'image/png', widthPx: 120, heightPx: 90, hasAlpha: true });

    const flat = await srv.processor.probeImage(await jpeg());
    expect(flat).toMatchObject({ mime: 'image/jpeg', widthPx: 640, heightPx: 480, hasAlpha: false });
  });

  it('refuses bytes that are not a supported image', async () => {
    await expect(srv.processor.probeImage(Buffer.from('not an image at all'))).rejects.toThrow(
      srv.errors.UnsupportedMediaTypeError,
    );

    const gif = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#123456' } })
      .gif()
      .toBuffer();
    await expect(srv.processor.probeImage(gif)).rejects.toThrow(srv.errors.UnsupportedMediaTypeError);
  });

  it('applies the project pixel ceiling, not a library default', async () => {
    const budget = srv.config.LIMITS.maxSourcePixels;
    const width = Math.ceil(Math.sqrt(budget)) + 1;
    const height = Math.ceil(budget / width) + 1;

    const huge = await sharp({ create: { width, height, channels: 3, background: '#000000' } })
      .png()
      .toBuffer();

    await expect(srv.processor.probeImage(huge)).rejects.toThrow(srv.errors.ValidationError);
    expect(width * height).toBeGreaterThan(budget);
  });

  it('turns a decode into a per-file verdict instead of an exception', async () => {
    const good = await file('good.png', await pngWithAlpha());
    const verdict = await srv.processor.inspectUpload({ path: good, name: 'portrait.png', size: 4096 });
    expect(verdict).toMatchObject({ valid: true, message: '', mime: 'image/png', widthPx: 120 });

    const bad = await file('bad.png', Buffer.from('<html></html>'));
    const rejected = await srv.processor.inspectUpload({ path: bad, name: 'portrait.png', size: 13 });
    expect(rejected.valid).toBe(false);
    expect(rejected.message).toBeTruthy();
  });

  it('bakes EXIF rotation into the result so width and height mean what they say', async () => {
    const rotated = await sharp(await jpeg(600, 300)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const path = await file('rotated.jpg', rotated);

    const source = await srv.processor.probeImage(path);
    expect(source).toMatchObject({ widthPx: 600, heightPx: 300, orientation: 6 });

    const result = await srv.processor.normaliseUpload({ path });
    expect(result).toMatchObject({ widthPx: 300, heightPx: 600, recompressed: true, metadataStripped: true });
    expect(result.mime).toBe('image/jpeg');
    expect(result.bytes).toBeGreaterThan(0);

    const published = await srv.processor.probeImage(join(srv.dir, result.name));
    expect(published).toMatchObject({ widthPx: 300, heightPx: 600, orientation: 1 });
  });

  it('keeps transparency and refuses to hide it in a JPEG', async () => {
    const path = await file('alpha.png', await pngWithAlpha());

    const asPng = await srv.processor.normaliseUpload({ path });
    expect(asPng).toMatchObject({ mime: 'image/png', hasAlpha: true, widthPx: 120, heightPx: 90 });

    await expect(srv.processor.normaliseUpload({ path, format: 'jpeg' })).rejects.toThrow(
      srv.errors.ValidationError,
    );
  });

  it('stops a runaway job instead of holding a worker forever', async () => {
    await expect(
      srv.processor.withTimeout(() => new Promise((resolve) => setTimeout(resolve, 500, 'done')), 20),
    ).rejects.toThrow(srv.errors.ProcessingTimeoutError);

    await expect(srv.processor.withTimeout(async () => 'fast', 1_000)).resolves.toBe('fast');
  });
});
