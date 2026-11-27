import { MEASUREMENT_LIMITS } from '@photoprint/shared';
import { gridCapacity, photoFootprintMm, printableAreaMm } from './dimensions.js';
import { mmToPoints, round } from './conversions.js';

/**
 * Geometry sanity checks that produce user-facing messages. Every check returns
 * `{code, severity, message}` or null so callers can collect them.
 *
 * @module engines/measurement/validation
 */

/**
 * @param {{widthMm:number,heightMm:number,marginsMm:Object,spacingMm:Object}} paper
 * @returns {LayoutIssue|null}
 */
export function validatePrintableArea(paper) {
  if (!(paper.widthMm > 0) || !(paper.heightMm > 0)) {
    return { severity: 'error', code: 'paper-invalid', message: 'Paper dimensions must be positive.' };
  }
  const area = printableAreaMm(paper);
  if (area.widthMm <= 0 || area.heightMm <= 0) {
    return {
      severity: 'error',
      code: 'paper-no-area',
      message: `Margins of ${round(paper.marginsMm.left + paper.marginsMm.right)} x ${round(
        paper.marginsMm.top + paper.marginsMm.bottom,
      )} mm leave no printable area on a ${paper.widthMm} x ${paper.heightMm} mm sheet.`,
    };
  }
  return null;
}

/**
 * Reports when a single photo (with its border footprint) cannot fit even once,
 * which is the most common cause of an "impossible layout".
 *
 * @param {{widthMm:number,heightMm:number}} paper
 * @param {{marginsMm:Object,spacingMm:Object}} paperSettings
 * @param {number} photoWidthMm
 * @param {number} photoHeightMm
 * @param {{mode:string,thicknessMm:number}} border
 * @returns {LayoutIssue|null}
 */
export function validatePhotoFits(paper, paperSettings, photoWidthMm, photoHeightMm, border) {
  const area = printableAreaMm({ widthMm: paper.widthMm, heightMm: paper.heightMm, ...paperSettings });
  const footprint = photoFootprintMm(photoWidthMm, photoHeightMm, border);
  const capacity = gridCapacity(
    area.widthMm,
    area.heightMm,
    footprint.widthMm,
    footprint.heightMm,
    paperSettings.spacingMm.horizontal,
    paperSettings.spacingMm.vertical,
  );
  if (capacity.columns === 0 || capacity.rows === 0) {
    return {
      severity: 'error',
      code: 'photo-too-large',
      message: `A ${round(photoWidthMm)} x ${round(photoHeightMm)} mm photo${
        footprint.outerInsetMm > 0 ? ` with a ${round(footprint.outerInsetMm)} mm outside border` : ''
      } does not fit the printable area (${round(area.widthMm)} x ${round(area.heightMm)} mm).`,
    };
  }
  return null;
}

/** @param {number} dpi @returns {LayoutIssue|null} */
export function validateExportDpi(dpi) {
  if (!Number.isFinite(dpi) || dpi <= 0) {
    return { severity: 'error', code: 'dpi-invalid', message: 'Export DPI must be a positive number.' };
  }
  if (dpi > 1200) {
    return {
      severity: 'warning',
      code: 'dpi-high',
      message: `${dpi} DPI produces very large rasters and may exhaust browser memory on big sheets.`,
    };
  }
  return null;
}

/**
 * Confirms the PDF page size a writer will emit still matches the physical
 * sheet after the unavoidable point rounding. Used by PdfValidator.
 *
 * @param {{width:number,height:number}} mediaBox points
 * @param {number} expectedWidthMm
 * @param {number} expectedHeightMm
 * @param {number} [tolerancePoints=0.5]
 * @returns {LayoutIssue|null}
 */
export function validatePdfMediaBox(mediaBox, expectedWidthMm, expectedHeightMm, tolerancePoints = 0.5) {
  const expectedWidthPt = mmToPoints(expectedWidthMm);
  const expectedHeightPt = mmToPoints(expectedHeightMm);
  const deltaWidth = Math.abs(mediaBox.width - expectedWidthPt);
  const deltaHeight = Math.abs(mediaBox.height - expectedHeightPt);

  if (deltaWidth > tolerancePoints || deltaHeight > tolerancePoints) {
    return {
      severity: 'error',
      code: 'pdf-media-box',
      message: `PDF page is ${round(mediaBox.width, 3)} x ${round(mediaBox.height, 3)} pt but should be ${round(
        expectedWidthPt,
        3,
      )} x ${round(expectedHeightPt, 3)} pt (${expectedWidthMm} x ${expectedHeightMm} mm).`,
    };
  }
  return null;
}

/**
 * Guards values coming from numeric inputs before they reach the stores.
 * @param {number} value
 * @param {'photo'|'paper'|'margin'|'spacing'|'border'|'text'} kind
 * @param {string} label
 * @returns {string} empty string when valid
 */
export function dimensionErrorMessage(value, kind, label) {
  const limits = MEASUREMENT_LIMITS[kind];
  if (!limits) return '';
  if (!Number.isFinite(value)) return `${label} must be a number.`;
  if (value < limits.minMm) return `${label} cannot be below ${limits.minMm} mm.`;
  if (value > limits.maxMm) return `${label} cannot exceed ${limits.maxMm} mm.`;
  return '';
}
