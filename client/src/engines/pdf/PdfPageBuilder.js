import { mmToPoints } from '../measurement/index.js';
import { parseColour } from './color.js';
import { drawBorder, drawCropMarks, footprintRectMm } from './PdfBorderRenderer.js';
import { embedPhoto } from './PdfImageRenderer.js';
import { drawTextObject } from './PdfTextRenderer.js';
import { rgb } from 'pdf-lib';

/**
 * Assembles a single PDF page from one export page: background, photos, borders,
 * vector text, then optional crop marks.
 *
 * @module engines/pdf/PdfPageBuilder
 */

/**
 * @param {PDFDocument} pdf
 * @param {Object} context
 * @param {ExportPage} exportPage
 * @returns {Promise<{page:PDFPage,report:Object}>}
 */
export async function buildPage(pdf, context, exportPage) {
  const widthPt = mmToPoints(exportPage.widthMm);
  const heightPt = mmToPoints(exportPage.heightMm);
  const page = pdf.addPage([widthPt, heightPt]);

  const background = parseColour(context.backgroundColor ?? '#ffffff');
  if (background.red !== 1 || background.green !== 1 || background.blue !== 1) {
    page.drawRectangle({
      x: 0,
      y: 0,
      width: widthPt,
      height: heightPt,
      color: rgb(background.red, background.green, background.blue),
    });
  }

  const report = { pageIndex: exportPage.index, images: [], texts: 0, borders: 0, cropMarks: false };

  for (const placement of exportPage.placements) {
    // Sequential per photo on purpose: a 600 DPI raster is tens of megabytes, and
    // rendering the whole sheet at once is how a browser tab dies.
    // eslint-disable-next-line no-await-in-loop
    const raster = await context.rasterProvider(placement, context);
    // eslint-disable-next-line no-await-in-loop
    const embedded = await embedPhoto(page, pdf, placement, raster, {
      pageHeightMm: exportPage.heightMm,
      dpi: context.dpi,
    });
    report.images.push({
      key: placement.key,
      format: raster.format,
      widthPx: raster.widthPx,
      heightPx: raster.heightPx,
      widthMm: placement.widthMm,
      heightMm: placement.heightMm,
      placedWidthPt: embedded.widthPt,
      placedHeightPt: embedded.heightPt,
      effectiveDpi: embedded.dpi,
      declaredDpi: placement.resolution?.dpi ?? 0,
    });

    if (drawBorder(page, placement, exportPage.heightMm)) report.borders += 1;

    for (const text of placement.texts ?? []) {
      // Font objects are cached per document, so this awaits only on the first box.
      // eslint-disable-next-line no-await-in-loop
      await drawTextObject(page, pdf, context.fontCache, text, {
        xMm: placement.xMm,
        yMm: placement.yMm,
        widthMm: placement.widthMm,
        heightMm: placement.heightMm,
        pageHeightMm: exportPage.heightMm,
      });
      report.texts += 1;
    }
  }

  if (context.cropMarks) {
    const footprints = exportPage.placements.map(footprintRectMm);
    for (const [index, placement] of exportPage.placements.entries()) {
      drawCropMarks(page, placement, exportPage.heightMm, {
        blockingMm: footprints.filter((_, other) => other !== index),
        sheetWidthMm: exportPage.widthMm,
        sheetHeightMm: exportPage.heightMm,
      });
    }
    report.cropMarks = true;
  }

  return { page, report };
}
