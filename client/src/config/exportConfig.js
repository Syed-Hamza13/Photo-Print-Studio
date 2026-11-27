import {
  CALIBRATION_REFERENCE_MM,
  DEFAULT_EXPORT_DPI,
  DPI_WARN_BELOW,
  EXPORT_DPI_OPTIONS,
} from '@photoprint/shared';

/**
 * Export defaults and the wording that must appear next to a printed sheet.
 *
 * @module config/exportConfig
 */

export const EXPORT_TARGETS = Object.freeze({
  pdf: 'pdf',
  png: 'png',
});

export const EXPORT_TARGET_OPTIONS = Object.freeze([
  { value: EXPORT_TARGETS.pdf, label: 'Print-ready PDF' },
  { value: EXPORT_TARGETS.png, label: 'PNG image of page 1' },
]);

export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  dpi: DEFAULT_EXPORT_DPI,
  target: EXPORT_TARGETS.pdf,
  jpegQuality: 0.95,
  forceFormat: null,
  cropMarks: false,
  printGuide: true,
  calibration: true,
  vectorText: true,
});

/**
 * A PDF's own dimensions cannot control the printer. This sentence is the only
 * honest way to protect the user's 35 x 45 mm passport photo.
 */
export const PRINT_ACCURACY_WARNING =
  'Print this document using Actual Size or 100% scale. Do not select Fit to Page.';

export const PRINTER_ACCURACY_NOTE = `Check the printed calibration bar measures exactly ${CALIBRATION_REFERENCE_MM} mm. If it does not, the printer is rescaling — document accuracy and printer accuracy are different things.`;

export const DPI_OPTIONS = EXPORT_DPI_OPTIONS.map((dpi) => ({
  value: dpi,
  label: `${dpi} DPI`,
}));

export const DPI_RECOMMENDATION = Object.freeze({
  warnBelow: DPI_WARN_BELOW,
  ideal: DEFAULT_EXPORT_DPI,
});

/** Progress stage labels, keyed by the engine's onProgress stage values. */
export const EXPORT_STAGES = Object.freeze({
  start: 'Preparing export',
  raster: 'Rendering photos at full resolution',
  page: 'Building pages',
  validate: 'Validating page dimensions',
  done: 'Finishing',
});

export const EXPORT_FILE_SUFFIX = '-photos';
