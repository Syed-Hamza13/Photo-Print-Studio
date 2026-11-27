import { PDFDocument } from 'pdf-lib';
import { mmToPoints, round } from '../measurement/index.js';
import { validatePdfMediaBox } from '../measurement/validation.js';

/**
 * Post-build verification. The PDF is re-opened from its own bytes and measured,
 * because an export is only "print ready" if the document agrees with the sheet it
 * was supposed to be.
 *
 * Two separate claims are checked and reported apart:
 *   - document accuracy: page MediaBox and placed image geometry (this module)
 *   - printer accuracy: cannot be proven here — see the calibration page
 *
 * @module engines/pdf/PdfValidator
 */

/** Points. A4 must read 595.276 x 841.890, so half a point is already a defect. */
const MEDIA_BOX_TOLERANCE_PT = 0.5;

/**
 * @param {Uint8Array} bytes
 * @param {ExportDocument} exportDocument
 * @param {{pages?:Object[]}} report
 * @returns {Promise<LayoutIssue[]>}
 */
export async function validatePdfOutput(bytes, exportDocument, report = {}) {
  const issues = [];

  let reloaded;
  try {
    reloaded = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    return [
      {
        severity: 'error',
        code: 'pdf-unreadable',
        message: `The generated PDF could not be re-opened for validation: ${error.message}`,
      },
    ];
  }

  const expectedSheetPages = exportDocument.pages.length;
  const extraPages = exportDocument.options.printGuide || exportDocument.options.calibration ? 1 : 0;
  if (reloaded.getPageCount() !== expectedSheetPages + extraPages) {
    issues.push({
      severity: 'error',
      code: 'pdf-page-count',
      message: `PDF has ${reloaded.getPageCount()} pages, expected ${expectedSheetPages + extraPages}.`,
    });
  }

  for (let index = 0; index < expectedSheetPages; index += 1) {
    const page = reloaded.getPage(index);
    const box = page.getMediaBox();
    const mismatch = validatePdfMediaBox(
      { width: box.width, height: box.height },
      exportDocument.pageWidthMm,
      exportDocument.pageHeightMm,
      MEDIA_BOX_TOLERANCE_PT,
    );
    if (mismatch) {
      issues.push({ ...mismatch, message: `Page ${index + 1}: ${mismatch.message}` });
    }
  }

  for (const image of report.images ?? []) {
    if (image.effectiveDpi < 150) {
      issues.push({
        severity: 'error',
        code: 'image-dpi-low',
        message: `${image.key} embeds at ${Math.round(image.effectiveDpi)} DPI — below any usable print density.`,
      });
    } else if (image.effectiveDpi < exportDocument.dpi - 1) {
      issues.push({
        severity: 'warning',
        code: 'image-dpi-interpolated',
        message: `${image.key} embeds ${image.widthPx} px which is ${Math.round(
          image.effectiveDpi,
        )} DPI, not the requested ${exportDocument.dpi} DPI. The source has no more detail to give.`,
      });
    }
  }

  const undersized = (report.images ?? []).filter(
    (image) => Math.abs(image.placedWidthPt - mmToPoints(image.widthMm ?? 0)) > MEDIA_BOX_TOLERANCE_PT,
  );
  if (undersized.length) {
    issues.push({
      severity: 'error',
      code: 'image-placement',
      message: `${undersized.length} image(s) are placed at a size that does not match their physical frame.`,
    });
  }

  return issues;
}

/**
 * Human-readable summary for the export dialog.
 * @param {{report:Object,issues:LayoutIssue[]}} result
 * @returns {string[]}
 */
export function describeExport(result) {
  const lines = [
    `${result.report.pageCount} page(s) at ${round(result.report.pageWidthMm, 1)} x ${round(
      result.report.pageHeightMm,
      1,
    )} mm`,
    `${result.report.images.length} embedded photo(s) at ${result.report.dpi} DPI target`,
  ];
  if (result.report.vectorTextCount) lines.push(`${result.report.vectorTextCount} vector text line(s) kept sharp`);
  if (result.report.borderCount) lines.push(`${result.report.borderCount} vector border(s)`);
  if (!result.issues.length) lines.push('Validation passed: page dimensions match the requested sheet exactly.');
  return lines;
}
