import { CALIBRATION_REFERENCE_MM, PDF_STANDARD } from '@photoprint/shared';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { mmToPoints, round } from '../measurement/index.js';
import { PdfExportError } from '../../utils/errors.js';
import { buildPage } from './PdfPageBuilder.js';
import { validatePdfOutput } from './PdfValidator.js';

/**
 * Top-level PDF assembly: exact physical pages, every exported sheet page, and an
 * optional calibration / print-instruction page.
 *
 * @module engines/pdf/PdfDocument
 */

const INK = rgb(0, 0, 0);
const GREY = rgb(0.45, 0.45, 0.45);
const REFERENCE_FRAME_MM = { width: 35, height: 45 };

/**
 * @param {ExportDocument} exportDocument
 * @param {Object} deps
 * @param {(placement:Object, context:Object)=>Promise<{bytes:Uint8Array,format:string,widthPx:number,heightPx:number}>} deps.rasterProvider
 * @param {(done:number,total:number,stage:string)=>void} [deps.onProgress]
 * @returns {Promise<{bytes:Uint8Array,pdf:PDFDocument,report:Object}>}
 */
export async function createPdf(exportDocument, deps) {
  if (!exportDocument?.pages?.length) {
    throw new PdfExportError('Nothing to export: the layout produced no pages.', {
      userMessage: 'No photos fit the current sheet. Adjust the sizes, margins or quantities and try again.',
    });
  }

  const pdf = await PDFDocument.create();
  pdf.setProducer('PhotoPrint Studio');
  pdf.setCreator('PhotoPrint Studio');
  pdf.setTitle(exportDocument.projectName);

  const context = {
    dpi: exportDocument.dpi,
    backgroundColor: exportDocument.backgroundColor,
    cropMarks: exportDocument.options.cropMarks,
    rasterProvider: deps.rasterProvider,
    fontCache: new Map(),
  };

  const reports = [];
  const total = exportDocument.pages.length;

  for (let index = 0; index < exportDocument.pages.length; index += 1) {
    deps.onProgress?.(index + 1, total, 'Rendering sheet pages');
    // One sheet at a time: each holds full-density rasters, so parallel pages
    // would multiply peak memory for no speed the user can perceive.
    // eslint-disable-next-line no-await-in-loop
    const { report } = await buildPage(pdf, context, exportDocument.pages[index]);
    reports.push(report);
  }

  if (exportDocument.options.printGuide || exportDocument.options.calibration) {
    deps.onProgress?.(total, total, 'Adding calibration page');
    await addCalibrationPage(pdf, exportDocument);
  }

  const bytes = await pdf.save({ useObjectStreams: true });

  const report = {
    pageCount: pdf.getPageCount(),
    sheetPages: exportDocument.pages.length,
    dpi: exportDocument.dpi,
    pageWidthMm: exportDocument.pageWidthMm,
    pageHeightMm: exportDocument.pageHeightMm,
    pages: reports,
    images: reports.flatMap((entry) => entry.images),
    vectorTextCount: reports.reduce((sum, entry) => sum + entry.texts, 0),
    borderCount: reports.reduce((sum, entry) => sum + entry.borders, 0),
    issues: [],
  };

  const issues = await validatePdfOutput(bytes, exportDocument, report);
  return { bytes, pdf, report: { ...report, issues }, issues };
}

/**
 * A page whose only job is to let the operator prove the printer did not rescale:
 * a ruled reference bar plus an outlined passport frame. Both are vector, so the
 * measurement in the document is exact.
 */
async function addCalibrationPage(pdf, exportDocument) {
  const widthMm = exportDocument.pageWidthMm;
  const heightMm = exportDocument.pageHeightMm;
  const page = pdf.addPage([mmToPoints(widthMm), mmToPoints(heightMm)]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  const marginMm = 15;
  const left = (extra = 0) => mmToPoints(marginMm + extra);
  const down = (cursorMm) => mmToPoints(heightMm - cursorMm);

  let cursorMm = marginMm;

  const write = (text, sizeMm, color = INK, extraLeft = 0) => {
    page.drawText(text, { x: left(extraLeft), y: down(cursorMm), size: mmToPoints(sizeMm), font, color });
  };

  write('PhotoPrint Studio - print calibration', 5);
  cursorMm += 10;

  const barY = down(cursorMm);
  page.drawLine({
    start: { x: left(), y: barY },
    end: { x: left(CALIBRATION_REFERENCE_MM), y: barY },
    thickness: mmToPoints(0.3),
    color: INK,
  });
  for (const offset of [0, CALIBRATION_REFERENCE_MM]) {
    page.drawLine({
      start: { x: left(offset), y: barY - mmToPoints(2) },
      end: { x: left(offset), y: barY + mmToPoints(2) },
      thickness: mmToPoints(0.3),
      color: INK,
    });
  }
  write(
    `Reference line: exactly ${CALIBRATION_REFERENCE_MM} mm (${round(CALIBRATION_REFERENCE_MM / 25.4, 3)} in)`,
    3,
    GREY,
    0,
  );
  cursorMm += 12;

  page.drawRectangle({
    x: left(),
    y: down(cursorMm + REFERENCE_FRAME_MM.height),
    width: mmToPoints(REFERENCE_FRAME_MM.width),
    height: mmToPoints(REFERENCE_FRAME_MM.height),
    borderColor: INK,
    borderWidth: mmToPoints(0.25),
  });
  write(`Check photo frame: ${REFERENCE_FRAME_MM.width} x ${REFERENCE_FRAME_MM.height} mm`, 3, GREY, CALIBRATION_REFERENCE_MM + 8);
  cursorMm += REFERENCE_FRAME_MM.height + 14;

  for (const message of [
    'Print this document using Actual Size or 100% scale. Do not select Fit to Page.',
    'Measure the reference line with a ruler. If it is not 50 mm, the printer is rescaling.',
    'Drivers can shrink the printable area, so document accuracy and printer accuracy are separate.',
    `Sheet used: ${round(widthMm, 1)} x ${round(heightMm, 1)} mm (${PDF_STANDARD.A4.widthMm} x ${PDF_STANDARD.A4.heightMm} mm is A4).`,
  ]) {
    write(message, 3.2);
    cursorMm += 7;
  }
}
