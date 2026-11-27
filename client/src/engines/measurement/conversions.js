import { MM_PER_INCH, POINTS_PER_INCH, POINTS_PER_MM, MM_PER_POINT, UNIT } from '@photoprint/shared';

/**
 * Every length conversion in the application resolves through this file.
 *
 * Internal representation is millimetres as a JavaScript number. Conversions
 * are pure divisions/multiplications with no intermediate rounding, so a value
 * can travel mm -> pt -> mm without drift. Rounding is applied only by
 * {@link mmToPixels} (raster output) and {@link formatLength} (display).
 *
 * @module engines/measurement/conversions
 */

/** Exact definitions, restated from shared constants for local clarity. */
export const MM_PER_CM = 10;

/** @param {number} mm @returns {number} */
export function mmToCm(mm) {
  return mm / MM_PER_CM;
}

/** @param {number} cm @returns {number} */
export function cmToMm(cm) {
  return cm * MM_PER_CM;
}

/** @param {number} mm @returns {number} */
export function mmToInches(mm) {
  return mm / MM_PER_INCH;
}

/** @param {number} inches @returns {number} */
export function inchesToMm(inches) {
  return inches * MM_PER_INCH;
}

/**
 * PDF user space: 1 point = 1/72 inch, therefore mm -> pt is exact at 72/25.4.
 * @param {number} mm
 * @returns {number} unrounded points
 */
export function mmToPoints(mm) {
  return mm * POINTS_PER_MM;
}

/** @param {number} points @returns {number} */
export function pointsToMm(points) {
  return points * MM_PER_POINT;
}

/**
 * Raster pixel count for a physical length at a given print density.
 * This is the only place pixel rounding is introduced.
 * @param {number} mm
 * @param {number} [dpi=300]
 * @returns {number} whole pixels, minimum 1
 */
export function mmToPixels(mm, dpi = 300) {
  return Math.max(1, Math.round(mmToInches(mm) * dpi));
}

/** @param {number} pixels @param {number} [dpi=300] @returns {number} mm */
export function pixelsToMm(pixels, dpi = 300) {
  return (pixels / dpi) * MM_PER_INCH;
}

/** @param {number} pixels @param {number} [dpi=300] @returns {number} inches */
export function pixelsToInches(pixels, dpi = 300) {
  return pixels / dpi;
}

/**
 * Converts a user-entered length in any supported unit to millimetres.
 * `px` requires the reference DPI because pixels carry no physical size.
 *
 * @param {number} value
 * @param {Unit} unit
 * @param {{dpi?:number}} [context]
 * @returns {number} millimetres
 */
export function toMillimetres(value, unit, context = {}) {
  switch (unit) {
    case UNIT.MM:
      return value;
    case UNIT.CM:
      return cmToMm(value);
    case UNIT.INCH:
      return inchesToMm(value);
    case UNIT.PIXEL:
      return pixelsToMm(value, context.dpi ?? 300);
    default:
      throw new RangeError(`Unsupported unit: ${unit}`);
  }
}

/**
 * Inverse of {@link toMillimetres}.
 * @param {number} mm
 * @param {Unit} unit
 * @param {{dpi?:number}} [context]
 * @returns {number}
 */
export function fromMillimetres(mm, unit, context = {}) {
  switch (unit) {
    case UNIT.MM:
      return mm;
    case UNIT.CM:
      return mmToCm(mm);
    case UNIT.INCH:
      return mmToInches(mm);
    case UNIT.PIXEL:
      return mmToPixels(mm, context.dpi ?? 300);
    default:
      throw new RangeError(`Unsupported unit: ${unit}`);
  }
}

/**
 * Unit step used when a user changes the display unit: the physical value must
 * stay identical, only the representation changes.
 * @param {number} value
 * @param {Unit} from
 * @param {Unit} to
 * @param {{dpi?:number}} [context]
 * @returns {number}
 */
export function convertLength(value, from, to, context = {}) {
  if (from === to) return value;
  return fromMillimetres(toMillimetres(value, from, context), to, context);
}

/**
 * Rounds to `decimals` for display only. Layout and export never call this.
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {number}
 */
export function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Formats a millimetre value for the UI in the active unit.
 * @param {number} mm
 * @param {Unit} [unit='mm']
 * @param {{dpi?:number,decimals?:number,showUnit?:boolean}} [options]
 * @returns {string}
 */
export function formatLength(mm, unit = UNIT.MM, options = {}) {
  const { dpi = 300, decimals = unit === UNIT.INCH ? 3 : 2, showUnit = true } = options;
  const converted = fromMillimetres(mm, unit, { dpi });
  const rounded = unit === UNIT.PIXEL ? Math.round(converted) : round(converted, decimals);
  const suffix = { [UNIT.MM]: ' mm', [UNIT.CM]: ' cm', [UNIT.INCH]: ' in', [UNIT.PIXEL]: ' px' }[unit] ?? '';
  return showUnit ? `${rounded}${suffix}` : `${rounded}`;
}

export { MM_PER_INCH, POINTS_PER_INCH, POINTS_PER_MM };
