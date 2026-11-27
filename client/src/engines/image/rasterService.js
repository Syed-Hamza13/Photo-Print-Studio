import { getAssetBitmap, getAssetBlob } from './assetRegistry.js';
import { canvasToBlob } from './canvas.js';
import { rasterCacheKey, renderPhoto } from './pipeline.js';
import { choosePlacementFormat } from '../render/exportModel.js';
import { releaseRaster, requestRaster } from '../../workers/imageWorkerClient.js';

/**
 * Turns (original asset + editing parameters + requested size) into image bytes,
 * with an LRU cache in front.
 *
 * Both consumers go through here:
 *   - the editor, asking for a screen-sized preview for the sheet
 *   - the exporter, asking for 300/600 DPI rasters to embed in the PDF
 *
 * Because both call the same pipeline, the preview is a smaller render of the same
 * instruction set rather than a different implementation.
 *
 * @module engines/image/rasterService
 */

/** Cached rasters, oldest first when evicting. */
const cache = new Map();
/** Renders started but not finished, so N copies of one request mean one render. */
const inFlight = new Map();
const MAX_CACHED_RASTERS = 24;

/**
 * The cache owns bytes, never object URLs.
 *
 * Eight copies of one photo are eight mounted `<img>` elements sharing a key. The
 * moment the cache revoked a displaced or evicted entry's URL, every image still
 * displaying it went blank — which is why the caller creates its own URL from
 * `blob` and revokes it when it is done. Bytes are the expensive part, and those
 * are what eviction actually frees.
 */
function remember(key, value) {
  cache.set(key, value);
  while (cache.size > MAX_CACHED_RASTERS) {
    cache.delete(cache.entries().next().value[0]);
  }
  return value;
}

/**
 * @typedef {Object} RasterResult
 * @property {Blob} blob
 * @property {Uint8Array} bytes
 * @property {number} widthPx
 * @property {number} heightPx
 * @property {'png'|'jpeg'} format
 * @property {number} upscale how much the source was stretched to get here
 */

/**
 * @param {Object} request
 * @param {string} request.assetId
 * @param {CropParams} [request.crop]
 * @param {AdjustmentSet} [request.adjustments]
 * @param {number} request.widthMm
 * @param {number} request.heightMm
 * @param {number} [request.dpi]
 * @param {number} [request.widthPx]
 * @param {number} [request.heightPx]
 * @param {string} [request.background]
 * @param {'png'|'jpeg'|null} [request.forceFormat]
 * @param {number} [request.jpegQuality]
 * @param {boolean} [request.preserveAlpha]
 * @returns {Promise<RasterResult>}
 */
export async function renderRaster(request) {
  const key = rasterCacheKey(request);
  const formatDecision = request.forceFormat
    ? { format: request.forceFormat }
    : request.preserveAlpha
      ? { format: 'png' }
      : { format: 'jpeg' };
  const cacheKey = `${key}:${formatDecision.format}`;

  if (cache.has(cacheKey)) {
    const cached = cache.get(cacheKey);
    cache.delete(cacheKey);
    cache.set(cacheKey, cached);
    return cached;
  }

  // Identical requests from sibling placements must share one render: eight copies
  // of one photo are otherwise eight worker jobs producing eight identical rasters.
  const running = inFlight.get(cacheKey);
  if (running) return running;

  const mimeType = formatDecision.format === 'png' ? 'image/png' : 'image/jpeg';
  const baseRequest = { ...request, mimeType: formatDecision.format };

  const promise = produceRaster(baseRequest, mimeType).then((result) => {
    inFlight.delete(cacheKey);
    return remember(cacheKey, result);
  });
  promise.catch(() => inFlight.delete(cacheKey));
  inFlight.set(cacheKey, promise);

  return promise;
}

async function produceRaster(request, mimeType) {
  const offThread = await renderOffThread(request, mimeType);
  if (offThread) return offThread;

  const source = await getAssetBitmap(request.assetId);
  const rendered = renderPhoto({ ...request, source });
  const blob = await canvasToBlob(rendered.canvas, {
    format: mimeType,
    quality: request.jpegQuality ?? 0.95,
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());

  return {
    blob,
    bytes,
    widthPx: rendered.widthPx,
    heightPx: rendered.heightPx,
    format: mimeType === 'image/png' ? 'png' : 'jpeg',
    upscale: rendered.upscale,
  };
}

/**
 * Attempts the same render inside the image worker. Returns null when workers are
 * unavailable so the caller falls back to the main thread.
 */
async function renderOffThread(request, mimeType) {
  if (typeof document === 'undefined') return null;
  try {
    const payload = {
      ...request,
      blob: getAssetBlob(request.assetId),
      mimeType,
    };
    const result = await requestRaster(payload);
    if (!result) return null;

    const blob = new Blob([result.bytes], { type: mimeType });
    return {
      blob,
      bytes: result.bytes,
      widthPx: result.widthPx,
      heightPx: result.heightPx,
      format: request.forceFormat ?? (mimeType === 'image/png' ? 'png' : 'jpeg'),
      upscale: result.upscale,
    };
  } catch {
    return null;
  }
}

/**
 * Raster for one export placement, sized from its physical millimetres and the
 * document DPI. This is the `rasterProvider` handed to the PDF engine.
 *
 * @param {ExportPlacement} placement
 * @param {{dpi:number,forceFormat?:'png'|'jpeg'|null,jpegQuality?:number}} context
 * @returns {Promise<RasterResult>}
 */
export async function provideExportRaster(placement, context) {
  const format = choosePlacementFormat(placement, context.forceFormat);
  const raster = await renderRaster({
    assetId: placement.assetId,
    crop: placement.crop,
    adjustments: placement.adjustments,
    widthMm: placement.widthMm,
    heightMm: placement.heightMm,
    widthPx: placement.targetWidthPx,
    heightPx: placement.targetHeightPx,
    background: placement.transparentBackground === false ? '#ffffff' : undefined,
    forceFormat: format.format,
    jpegQuality: context.jpegQuality,
  });

  return raster;
}

/** Drops cached rasters for an asset after its editing parameters changed. */
export function invalidateAssetRaster(assetId) {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${assetId}/`)) cache.delete(key);
  }
  releaseRaster(assetId);
}

export function clearRasterCache() {
  cache.clear();
}

export function rasterCacheSize() {
  return cache.size;
}
