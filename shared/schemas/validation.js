import { MEASUREMENT_LIMITS, SUPPORTED_EXTENSIONS, SUPPORTED_MIME_TYPES, UPLOAD_LIMITS } from '../constants/physical.js';

/**
 * Lightweight runtime validators shared by the client UI and the Express API.
 * They return `{ valid, message }` instead of throwing so callers can surface
 * the reason to the user.
 *
 * @module shared/schemas
 */

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * @param {unknown} value
 * @param {{minMm:number,maxMm:number}} limits
 * @param {string} label
 * @returns {{valid:boolean,message:string,value:number}}
 */
export function validateDimensionMm(value, limits, label) {
  const number = typeof value === 'string' ? Number(value.trim()) : value;
  if (!isFiniteNumber(number)) {
    return { valid: false, message: `${label} must be a number.`, value: number };
  }
  if (number < limits.minMm || number > limits.maxMm) {
    return {
      valid: false,
      message: `${label} must be between ${limits.minMm} mm and ${limits.maxMm} mm.`,
      value: number,
    };
  }
  return { valid: true, message: '', value: number };
}

export function validatePhotoSize(widthMm, heightMm) {
  const width = validateDimensionMm(widthMm, MEASUREMENT_LIMITS.photo, 'Photo width');
  if (!width.valid) return width;
  const height = validateDimensionMm(heightMm, MEASUREMENT_LIMITS.photo, 'Photo height');
  return height.valid ? { valid: true, message: '', value: { widthMm: width.value, heightMm: height.value } } : height;
}

export function validatePaperSize(widthMm, heightMm) {
  const width = validateDimensionMm(widthMm, MEASUREMENT_LIMITS.paper, 'Paper width');
  if (!width.valid) return width;
  const height = validateDimensionMm(heightMm, MEASUREMENT_LIMITS.paper, 'Paper height');
  return height.valid ? { valid: true, message: '', value: { widthMm: width.value, heightMm: height.value } } : height;
}

/**
 * Margins and spacing are checked against the printable area so an impossible
 * sheet is reported before the layout engine runs.
 */
export function validatePaperConfig(paper) {
  for (const [key, value] of Object.entries(paper.marginsMm ?? {})) {
    const result = validateDimensionMm(value, MEASUREMENT_LIMITS.margin, `Margin (${key})`);
    if (!result.valid) return result;
  }
  for (const [key, value] of Object.entries(paper.spacingMm ?? {})) {
    const result = validateDimensionMm(value, MEASUREMENT_LIMITS.spacing, `Spacing (${key})`);
    if (!result.valid) return result;
  }
  const size = validatePaperSize(paper.widthMm, paper.heightMm);
  if (!size.valid) return size;

  const horizontalUsed = paper.marginsMm.left + paper.marginsMm.right;
  const verticalUsed = paper.marginsMm.top + paper.marginsMm.bottom;
  if (horizontalUsed >= paper.widthMm || verticalUsed >= paper.heightMm) {
    return { valid: false, message: 'Margins leave no printable area on this sheet.', value: null };
  }
  return { valid: true, message: '', value: paper };
}

export function fileExtensionOf(name = '') {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

/**
 * Extension alone is never trusted; `detectedMime` comes from decoding the
 * bytes (browser `File.type` after a successful decode, or sharp's metadata
 * on the server).
 */
export function validateImageFile({ name, size, detectedMime, widthPx, heightPx }, limits = {}) {
  const maxBytes = limits.maxBytesPerFile ?? UPLOAD_LIMITS.maxBytesPerFile;
  const extension = fileExtensionOf(name);
  const mime = (detectedMime ?? '').toLowerCase();

  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return { valid: false, message: `"${extension || 'unknown'}" is not supported. Use JPG, JPEG, PNG or WEBP.` };
  }
  if (!mime) return { valid: false, message: `"${name}" could not be decoded as an image. The file may be corrupted.` };
  if (!SUPPORTED_MIME_TYPES[mime]) return { valid: false, message: `Detected "${mime}" which is not a supported image format.` };
  if (!isFiniteNumber(size) || size <= 0) return { valid: false, message: `"${name}" is empty.` };
  if (size > maxBytes) {
    return { valid: false, message: `"${name}" is ${(size / 1024 / 1024).toFixed(1)} MB. Limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.` };
  }
  if (!isFiniteNumber(widthPx) || !isFiniteNumber(heightPx) || widthPx < 1 || heightPx < 1) {
    return { valid: false, message: `"${name}" reports invalid dimensions.` };
  }
  const maxPixels = limits.maxSourcePixels ?? UPLOAD_LIMITS.maxSourcePixels;
  if (widthPx * heightPx > maxPixels) {
    return {
      valid: false,
      message: `"${name}" is ${widthPx} x ${heightPx} px, which exceeds the ${maxPixels.toLocaleString()} pixel working limit.`,
    };
  }
  return { valid: true, message: '' };
}
