/**
 * Colour parsing for pdf-lib, which needs 0..1 channels. Supports #rgb,
 * #rrggbb and #rrggbbaa so a colour input and an opacity slider stay expressible
 * in one value.
 *
 * @module engines/pdf/color
 */

/** @param {string} hex @returns {{red:number,green:number,blue:number,alpha:number}} */
export function parseColour(hex) {
  const value = (hex ?? '#000000').trim().replace('#', '');
  const expand = (chunk) => Number.parseInt(chunk.length === 1 ? chunk.repeat(2) : chunk, 16) / 255;

  if (value.length === 3 || value.length === 4) {
    return { red: expand(value.slice(0, 1)), green: expand(value.slice(1, 2)), blue: expand(value.slice(2, 3)), alpha: value.length === 4 ? expand(value.slice(3, 4)) : 1 };
  }
  if (value.length === 6 || value.length === 8) {
    return { red: expand(value.slice(0, 2)), green: expand(value.slice(2, 4)), blue: expand(value.slice(4, 6)), alpha: value.length === 8 ? expand(value.slice(6, 8)) : 1 };
  }
  return { red: 0, green: 0, blue: 0, alpha: 1 };
}

/**
 * @param {Object} rgb channels in 0..1
 * @param {number} [opacity=1]
 * @returns {{r:number,g:number,b:number,opacity:number}} pdf-lib colour shape
 */
export function toPdfColour(rgb, opacity = 1) {
  return { r: rgb.red, g: rgb.green, b: rgb.blue, opacity: Math.max(0, Math.min(1, opacity)) };
}

/** @param {{red:number,green:number,blue:number,alpha:number}} colour @returns {string} */
export function toHex(colour) {
  const channel = (value) => Math.round(Math.max(0, Math.min(1, value)) * 255).toString(16).padStart(2, '0');
  return `#${channel(colour.red)}${channel(colour.green)}${channel(colour.blue)}`;
}
