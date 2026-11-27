import { DPI_IDEAL, DPI_WARN_BELOW } from '@photoprint/shared';
import { mmToInches, mmToPixels } from './conversions.js';

/**
 * Resolution maths: how much real detail a source image can deliver at a given
 * physical print size, and what raster size an export target demands.
 *
 * Upscaling never invents detail — it only stretches existing pixels. Every
 * function here reports the truth so the UI can warn instead of pretending.
 *
 * @module engines/measurement/dpi
 */

/**
 * Effective density a cropped source region delivers when printed at `widthMm`.
 * @param {number} sourcePixels pixels available across the printed axis
 * @param {number} widthMm printed size of that axis
 * @returns {number} DPI (may be fractional)
 */
export function effectiveDpi(sourcePixels, widthMm) {
  if (!(sourcePixels > 0) || !(widthMm > 0)) return 0;
  return sourcePixels / mmToInches(widthMm);
}

/**
 * Raster dimensions the exporter should produce for a physical size.
 * @param {number} widthMm
 * @param {number} heightMm
 * @param {number} [dpi=300]
 * @returns {{widthPx:number,heightPx:number,dpi:number}}
 */
export function targetRasterSize(widthMm, heightMm, dpi = 300) {
  return {
    widthPx: mmToPixels(widthMm, dpi),
    heightPx: mmToPixels(heightMm, dpi),
    dpi,
  };
}

/**
 * How many times larger the export raster is than the available source pixels.
 * A factor above 1 means genuine upscaling.
 * @param {number} sourcePixels
 * @param {number} widthMm
 * @param {number} dpi
 * @returns {number}
 */
export function upscaleFactor(sourcePixels, widthMm, dpi) {
  const target = mmToPixels(widthMm, dpi);
  if (!(sourcePixels > 0)) return Infinity;
  return target / sourcePixels;
}

/**
 * Single decision point for the quality banner. `level` maps to UI severity;
 * callers must not re-derive it from raw numbers.
 *
 * @param {number} sourcePixels across the printed axis
 * @param {number} widthMm printed width
 * @param {number} dpi export density
 * @returns {{level:'ok'|'warning'|'error',dpi:number,message:string,upscale:number}}
 */
export function assessResolution(sourcePixels, widthMm, dpi) {
  const printedDpi = effectiveDpi(sourcePixels, widthMm);
  const upscale = sourcePixels > 0 ? mmToPixels(widthMm, dpi) / sourcePixels : Infinity;

  if (!(printedDpi > 0)) {
    return { level: 'error', dpi: 0, upscale, message: 'No source pixels available for this photo.' };
  }
  if (printedDpi < DPI_WARN_BELOW) {
    return {
      level: 'error',
      dpi: printedDpi,
      upscale,
      message: `Source delivers ${Math.round(printedDpi)} DPI at this size — below the ${DPI_WARN_BELOW} DPI minimum for print.`,
    };
  }
  if (printedDpi < dpi) {
    return {
      level: 'warning',
      dpi: printedDpi,
      upscale,
      message: `Source delivers ${Math.round(printedDpi)} DPI, so the ${dpi} DPI export is interpolated and adds no detail.`,
    };
  }
  if (printedDpi < DPI_IDEAL) {
    return {
      level: 'warning',
      dpi: printedDpi,
      upscale,
      message: `Source delivers ${Math.round(printedDpi)} DPI — acceptable, but short of the ${DPI_IDEAL} DPI print standard.`,
    };
  }
  return { level: 'ok', dpi: printedDpi, upscale, message: `Source detail is sufficient for ${dpi} DPI at this size.` };
}

/**
 * Density a source bitmap natively has per millimetre of itself — used before a
 * print size is chosen, to describe the asset rather than the placement.
 * @param {number} widthPx
 * @param {number} heightPx
 * @param {number} dpi
 * @returns {{widthMm:number,heightMm:number}}
 */
export function rasterSizeToMm(widthPx, heightPx, dpi) {
  return {
    widthMm: (widthPx / dpi) * 25.4,
    heightMm: (heightPx / dpi) * 25.4,
  };
}
