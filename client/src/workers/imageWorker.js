import { canvasToBlob } from '../engines/image/canvas.js';
import { renderPhoto } from '../engines/image/pipeline.js';

/**
 * Off-main-thread rasterisation.
 *
 * A 600 DPI sheet with thirty photos decodes and resamples tens of millions of
 * pixels; doing that on the main thread freezes the editor. The worker receives a
 * Blob (structured-cloneable, no copy of the bytes) plus the editing parameters and
 * returns encoded image bytes.
 *
 * Decoded bitmaps are cached here so repeated previews of the same upload are
 * decoded once, not once per request.
 *
 * @module workers/imageWorker
 */

/** @type {Map<string,Promise<ImageBitmap>>} */
const bitmapCache = new Map();
const MAX_CACHED_BITMAPS = 4;

async function getBitmap(assetId, blob) {
  const cached = bitmapCache.get(assetId);
  if (cached) return cached;

  const promise = createImageBitmap(blob, { imageOrientation: 'from-image' });
  bitmapCache.set(assetId, promise);

  if (bitmapCache.size > MAX_CACHED_BITMAPS) {
    const [oldestId, oldest] = bitmapCache.entries().next().value;
    bitmapCache.delete(oldestId);
    oldest.then((bitmap) => bitmap.close?.()).catch(() => {});
  }
  return promise;
}

self.onmessage = async (event) => {
  const { id, type, payload } = event.data ?? {};

  try {
    if (type === 'raster') {
      const source = await getBitmap(payload.assetId, payload.blob);
      const rendered = renderPhoto({ ...payload, source });
      const blob = await canvasToBlob(rendered.canvas, {
        format: payload.mimeType,
        quality: payload.jpegQuality ?? 0.95,
      });
      const bytes = new Uint8Array(await blob.arrayBuffer());

      self.postMessage({
        id,
        ok: true,
        result: {
          bytes,
          widthPx: rendered.widthPx,
          heightPx: rendered.heightPx,
          upscale: rendered.upscale,
        },
      });
      return;
    }

    if (type === 'release') {
      const cached = bitmapCache.get(payload.assetId);
      bitmapCache.delete(payload.assetId);
      cached?.then((bitmap) => bitmap.close?.()).catch(() => {});
      self.postMessage({ id, ok: true });
      return;
    }

    throw new Error(`Unknown worker message type: ${type}`);
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message ?? String(error) });
  }
};
