import { ARRANGEMENT_MODE, ORIENTATION, PDF_STANDARD, UNIT } from './units.js';

/**
 * Fixed physical ratios used by the measurement and layout engines.
 * 1 inch = 25.4 mm and 1 PDF point = 1/72 inch are exact definitions.
 */
export const MM_PER_INCH = 25.4;
export const POINTS_PER_INCH = 72;
export const POINTS_PER_MM = POINTS_PER_INCH / MM_PER_INCH;
export const MM_PER_POINT = MM_PER_INCH / POINTS_PER_INCH;

export const DEFAULT_EXPORT_DPI = 300;
export const EXPORT_DPI_OPTIONS = Object.freeze([300, 600]);

/** A printable photo is unusable below roughly 200 DPI; 300 is the print standard. */
export const DPI_WARN_BELOW = 200;
export const DPI_IDEAL = DEFAULT_EXPORT_DPI;

export const DEFAULT_UNIT = UNIT.MM;

/** Passport 35 x 45 mm is the default preset, not the only supported size. */
export const PHOTO_PRESETS = Object.freeze([
  { id: 'passport', label: 'Passport Photo', widthMm: 35, heightMm: 45 },
  { id: 'visa', label: 'Visa Photo', widthMm: 51, heightMm: 51 },
  { id: 'us_passport', label: 'US Passport (2 x 2 in)', widthMm: 50.8, heightMm: 50.8 },
  { id: 'id_card', label: 'ID Card Photo', widthMm: 25, heightMm: 35 },
  { id: 'stamp', label: 'Stamp Size', widthMm: 20, heightMm: 25 },
  { id: 'pan_card', label: 'PAN / Small ID', widthMm: 35, heightMm: 25 },
  { id: 'custom', label: 'Custom Photo', widthMm: 35, heightMm: 45 },
]);

export const DEFAULT_PHOTO_PRESET_ID = 'passport';

/**
 * Paper presets store the canonical portrait dimensions. Orientation swaps
 * them at render time so a single source of truth stays exact.
 */
export const PAPER_PRESETS = Object.freeze([
  { id: 'A4', label: 'A4 (210 x 297 mm)', ...PDF_STANDARD.A4 },
  { id: 'A3', label: 'A3 (297 x 420 mm)', ...PDF_STANDARD.A3 },
  { id: 'A5', label: 'A5 (148 x 210 mm)', ...PDF_STANDARD.A5 },
  { id: 'letter', label: 'US Letter (215.9 x 279.4 mm)', ...PDF_STANDARD.LETTER },
  { id: 'custom', label: 'Custom Size', widthMm: 210, heightMm: 297 },
]);

export const DEFAULT_PAPER_PRESET_ID = 'A4';

/** Bounds used by dimension inputs — validated, not silently clamped. */
export const MEASUREMENT_LIMITS = Object.freeze({
  photo: { minMm: 5, maxMm: 500 },
  paper: { minMm: 50, maxMm: 1200 },
  margin: { minMm: 0, maxMm: 100 },
  spacing: { minMm: 0, maxMm: 50 },
  border: { minMm: 0, maxMm: 10 },
  text: { minMm: 1, maxMm: 500 },
});

/** Length of the printed ruler used to prove the printer did not rescale. */
export const CALIBRATION_REFERENCE_MM = 50;

export const DEFAULT_ALIGNMENT = Object.freeze({
  horizontal: 'center',
  vertical: 'top',
});

export const DEFAULT_ARRANGEMENT_MODE = ARRANGEMENT_MODE.PERSON_WISE;

export const DEFAULT_PAPER = Object.freeze({
  presetId: DEFAULT_PAPER_PRESET_ID,
  widthMm: PDF_STANDARD.A4.widthMm,
  heightMm: PDF_STANDARD.A4.heightMm,
  orientation: ORIENTATION.PORTRAIT,
  marginsMm: { top: 10, right: 10, bottom: 10, left: 10 },
  spacingMm: { horizontal: 2, vertical: 2 },
  backgroundColor: '#ffffff',
  alignment: DEFAULT_ALIGNMENT,
});

export const DEFAULT_GUIDES = Object.freeze({
  showRulers: true,
  showGrid: true,
  snapToGrid: false,
  showSafeArea: true,
  showCenterGuides: true,
  gridMm: 5,
  safeAreaMm: 3,
});

export const DEFAULT_ADJUSTMENTS = Object.freeze({
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  sharpness: 0,
  warmth: 0,
  grayscale: 0,
});

export const ADJUSTMENT_RANGES = Object.freeze({
  brightness: { min: -100, max: 100, step: 1 },
  contrast: { min: -100, max: 100, step: 1 },
  saturation: { min: -100, max: 100, step: 1 },
  exposure: { min: -100, max: 100, step: 1 },
  sharpness: { min: 0, max: 100, step: 1 },
  warmth: { min: -100, max: 100, step: 1 },
  grayscale: { min: 0, max: 100, step: 1 },
});

/** Slider keys in the exact order they are rendered in the properties panel. */
export const ADJUSTMENT_FIELDS = Object.freeze([
  { key: 'brightness', label: 'Brightness' },
  { key: 'contrast', label: 'Contrast' },
  { key: 'saturation', label: 'Saturation' },
  { key: 'exposure', label: 'Exposure' },
  { key: 'sharpness', label: 'Sharpness' },
  { key: 'warmth', label: 'Warmth' },
  { key: 'grayscale', label: 'Grayscale' },
]);

export const DEFAULT_BORDER = Object.freeze({
  mode: 'inside',
  thicknessMm: 0.5,
  color: '#000000',
  opacity: 1,
  style: 'solid',
});

export const DEFAULT_CROP = Object.freeze({
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  rotationDeg: 0,
  flipX: false,
  flipY: false,
  fit: 'cover',
});

export const UPLOAD_LIMITS = Object.freeze({
  maxBytesPerFile: 25 * 1024 * 1024,
  maxFilesPerBatch: 40,
  maxSourcePixels: 60_000_000,
});

export const SUPPORTED_MIME_TYPES = Object.freeze({
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});

export const SUPPORTED_EXTENSIONS = Object.freeze(['jpg', 'jpeg', 'png', 'webp']);

/** PDF standard-14 families available without bundling a font binary. */
export const PDF_VECTOR_FONT_FAMILIES = Object.freeze([
  { value: 'Helvetica', label: 'Helvetica (sans)' },
  { value: 'Times', label: 'Times (serif)' },
  { value: 'Courier', label: 'Courier (mono)' },
]);

export const EDIT_HISTORY_LIMIT = 60;
