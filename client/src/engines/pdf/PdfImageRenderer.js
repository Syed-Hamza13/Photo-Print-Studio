import { mmToInches, mmToPixels, mmToPoints } from '../measurement/index.js';
import { PdfExportError } from '../../utils/errors.js';

/**
 * Places already-rasterised photo bytes onto a PDF page at an exact physical
 * rectangle. The raster comes from the high-resolution pipeline, never from the
 * editor canvas, and the placement rectangle is derived from millimetres.
 *
 * @module engines/pdf/PdfImageRenderer
 */

/**
 * @param {import('pdf-lib').PDFPage} page
 * @param {import('pdf-lib').PDFDocument} pdf
 * @param {ExportPlacement} placement
 * @param {{bytes:Uint8Array|ArrayBuffer,format:'png'|'jpeg',widthPx:number,heightPx:number}} raster
 * @param {{pageHeightMm:number,dpi:number}} context
 * @returns {Promise<{image:Object,widthPt:number,heightPt:number,dpi:number,format:string}>}
 */
export async function embedPhoto(page, pdf, placement, raster, context) {
  if (!raster?.bytes) throw new PdfExportError(`No raster produced for photo ${placement.key}.`);

  const image = raster.format === 'png' ? await pdf.embedPng(raster.bytes) : await pdf.embedJpg(raster.bytes);
  const widthPt = mmToPoints(placement.widthMm);
  const heightPt = mmToPoints(placement.heightMm);

  page.drawImage(image, {
    x: mmToPoints(placement.xMm),
    y: mmToPoints(context.pageHeightMm - placement.yMm - placement.heightMm),
    width: widthPt,
    height: heightPt,
  });

  return {
    image,
    format: raster.format,
    widthPt,
    heightPt,
    dpi: raster.widthPx / mmToInches(placement.widthMm),
  };
}

/**
 * Raster size a placement must be rendered at. Kept next to the embedder so the
 * browser raster provider and the export validator use one formula.
 *
 * @param {{widthMm:number,heightMm:number}} placement
 * @param {number} dpi
 * @returns {{widthPx:number,heightPx:number}}
 */
export function expectedRasterSize(placement, dpi) {
  return {
    widthPx: mmToPixels(placement.widthMm, dpi),
    heightPx: mmToPixels(placement.heightMm, dpi),
  };
}
