/**
 * Canvas allocation that works in a browser, in a Web Worker, and degrades with a
 * clear error in a plain Node test run.
 *
 * @module engines/image/canvas
 */

/**
 * @param {number} width
 * @param {number} height
 * @returns {{width:number,height:number,getContext:function}}
 */
export function createCanvas(width, height) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));

  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  throw new Error('No canvas implementation available in this environment.');
}

/** @param {number} width @param {number} height @returns {{data:Uint8ClampedArray,width:number,height:number}} */
export function createFrame(width, height) {
  return { data: new Uint8ClampedArray(Math.max(1, width) * Math.max(1, height) * 4), width, height };
}

/**
 * Converts a canvas-like object to bytes. Falls back to a canvas copy when the
 * implementation lacks `convertToBlob` (HTMLCanvasElement only has `toBlob`).
 *
 * @param {OffscreenCanvas|HTMLCanvasElement} canvas
 * @param {{format?:'image/png'|'image/jpeg',quality?:number}} [options]
 * @returns {Promise<Blob>}
 */
export async function canvasToBlob(canvas, options = {}) {
  const format = options.format ?? 'image/png';
  const quality = options.quality ?? 0.95;

  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type: format, quality });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Canvas could not be encoded.'))), format, quality);
  });
}
