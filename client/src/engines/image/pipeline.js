import { DEFAULT_CROP, FIT_MODE } from '@photoprint/shared';
import { fitBox, mmToPixels } from '../measurement/index.js';
import { applyAdjustments, adjustmentsSignature } from './adjustments.js';
import { createCanvas } from './canvas.js';

/**
 * High-resolution photo rasterisation.
 *
 * This is the single path from an immutable source asset plus stored editing
 * parameters to a raster image. Both the editor preview and the PDF export call
 * it — the preview asks for screen-sized pixels, the export asks for
 * `mmToPixels(sizeMm, 300|600)`. Because there is one implementation, the editor
 * cannot drift from the print, and the print never samples the editor's canvas.
 *
 * Fixed operation order (crop parameters are interpreted against this order):
 *   1. flip  2. rotate  3. crop (normalised rect of the flipped/rotated image)
 *   4. fit into the physical frame  5. adjustments
 *
 * @module engines/image/pipeline
 */

/**
 * Bounding box after rotating a bitmap by an arbitrary angle.
 * @param {number} width
 * @param {number} height
 * @param {number} rotationDeg
 * @returns {{width:number,height:number}}
 */
export function rotatedBounds(width, height, rotationDeg) {
  const radians = (rotationDeg * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  return {
    width: Math.max(1, Math.round(width * cosine + height * sine)),
    height: Math.max(1, Math.round(width * sine + height * cosine)),
  };
}

/**
 * Pixel rectangle a normalised crop selects out of the flipped/rotated image.
 * @param {CropParams} crop
 * @param {number} sourceWidthPx
 * @param {number} sourceHeightPx
 * @returns {{x:number,y:number,width:number,height:number}}
 */
export function cropRectangleInPixels(crop, sourceWidthPx, sourceHeightPx) {
  const params = { ...DEFAULT_CROP, ...crop };
  const x = Math.max(0, Math.min(sourceWidthPx - 1, params.x * sourceWidthPx));
  const y = Math.max(0, Math.min(sourceHeightPx - 1, params.y * sourceHeightPx));
  const width = Math.max(1, Math.min(sourceWidthPx - x, params.width * sourceWidthPx));
  const height = Math.max(1, Math.min(sourceHeightPx - y, params.height * sourceHeightPx));
  return { x, y, width, height };
}

/**
 * Draws the flipped/rotated source into its own canvas. Skipped entirely for the
 * common identity case so a large photo costs one draw instead of two.
 */
function orientate(source, crop, workWidth, workHeight) {
  const rotation = Number.isFinite(crop?.rotationDeg) ? crop.rotationDeg : 0;
  const needsOrient = rotation !== 0 || crop?.flipX || crop?.flipY;
  if (!needsOrient) return { canvas: source, width: workWidth, height: workHeight };

  const bounds = rotatedBounds(workWidth, workHeight, rotation);
  const canvas = createCanvas(bounds.width, bounds.height);
  const context = canvas.getContext('2d');
  context.translate(bounds.width / 2, bounds.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.scale(crop?.flipX ? -1 : 1, crop?.flipY ? -1 : 1);
  context.drawImage(source, -workWidth / 2, -workHeight / 2, workWidth, workHeight);
  return { canvas, width: bounds.width, height: bounds.height };
}

/**
 * @typedef {Object} PhotoRenderRequest
 * @property {{width:number,height:number}} source decodable bitmap
 * @property {CropParams} [crop]
 * @property {AdjustmentSet} [adjustments]
 * @property {number} [widthMm] printed photo width, unless sized in pixels
 * @property {number} [heightMm] printed photo height, unless sized in pixels
 * @property {number} dpi raster density to produce
 * @property {number} [widthPx] overrides dpi (preview sizing)
 * @property {number} [heightPx]
 * @property {string} [background] fill colour when the source has alpha
 */

/**
 * Renders one photo at the requested raster size.
 *
 * @param {PhotoRenderRequest} request
 * @returns {{canvas:OffscreenCanvas|HTMLCanvasElement,widthPx:number,heightPx:number,sourcePixels:number,upscale:number}}
 */
export function renderPhoto(request) {
  const crop = { ...DEFAULT_CROP, ...(request.crop ?? {}) };
  const sourceWidth = request.source.width;
  const sourceHeight = request.source.height;

  const widthPx = Math.max(1, Math.round(request.widthPx ?? mmToPixels(request.widthMm, request.dpi)));
  const heightPx = Math.max(1, Math.round(request.heightPx ?? mmToPixels(request.heightMm, request.dpi)));

  const oriented = orientate(request.source, crop, sourceWidth, sourceHeight);
  const rect = cropRectangleInPixels(crop, oriented.width, oriented.height);
  const fit = fitBox(rect.width, rect.height, widthPx, heightPx, crop.fit ?? FIT_MODE.COVER);

  const canvas = createCanvas(widthPx, heightPx);
  const context = canvas.getContext('2d', { alpha: !request.background });

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  if (request.background) {
    context.fillStyle = request.background;
    context.fillRect(0, 0, widthPx, heightPx);
  }

  context.drawImage(
    oriented.canvas,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    fit.offsetX,
    fit.offsetY,
    fit.width,
    fit.height,
  );

  const imageData = context.getImageData(0, 0, widthPx, heightPx);
  applyAdjustments(imageData, request.adjustments);
  context.putImageData(imageData, 0, 0);

  return {
    canvas,
    widthPx,
    heightPx,
    sourcePixels: Math.round(rect.width),
    upscale: rect.width > 0 ? widthPx / rect.width : Infinity,
  };
}

/**
 * A request sized in pixels has no millimetres to key on — the crop stage asks for
 * a stage-sized raster of the whole photo. `widthPx`/`heightPx` below carry the
 * identity for those, so the absent size must not throw.
 */
function physical(valueMm) {
  return Number.isFinite(valueMm) ? valueMm.toFixed(4) : 'px';
}

/**
 * Cache key for a rasterised photo. Physical size is included in millimetres so a
 * photo moved to a different frame never reuses a stale bitmap.
 *
 * @param {PhotoRenderRequest} request
 * @returns {string}
 */
export function rasterCacheKey(request) {
  const crop = { ...DEFAULT_CROP, ...(request.crop ?? {}) };
  return [
    request.assetId ?? 'source',
    physical(request.widthMm),
    physical(request.heightMm),
    request.widthPx ?? Math.round(mmToPixels(request.widthMm, request.dpi)),
    request.heightPx ?? Math.round(mmToPixels(request.heightMm, request.dpi)),
    `${crop.x.toFixed(5)},${crop.y.toFixed(5)},${crop.width.toFixed(5)},${crop.height.toFixed(5)}`,
    crop.rotationDeg,
    Number(Boolean(crop.flipX)),
    Number(Boolean(crop.flipY)),
    crop.fit,
    adjustmentsSignature(request.adjustments),
    request.background ?? 'alpha',
  ].join('/');
}
