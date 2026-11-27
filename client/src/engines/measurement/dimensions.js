import { BORDER_MODE } from '@photoprint/shared';

/**
 * Geometric helpers shared by the layout engine, the editor overlay and the
 * export renderer. All inputs and outputs are millimetres.
 *
 * @module engines/measurement/dimensions
 */

/**
 * The border is a decoration *around* the declared photo size, and only some
 * modes consume extra sheet area. The layout engine reserves the footprint, not
 * the photo, so an outside border can never be silently clipped.
 *
 * @param {number} widthMm declared photo width
 * @param {number} heightMm declared photo height
 * @param {{mode:BorderMode,thicknessMm:number}} border
 * @returns {{widthMm:number,heightMm:number,outerInsetMm:number}}
 */
export function photoFootprintMm(widthMm, heightMm, border) {
  const thickness = Math.max(0, border?.thicknessMm ?? 0);
  const outerInsetMm =
    border?.mode === BORDER_MODE.OUTSIDE ? thickness : border?.mode === BORDER_MODE.CENTER ? thickness / 2 : 0;

  return {
    widthMm: widthMm + outerInsetMm * 2,
    heightMm: heightMm + outerInsetMm * 2,
    outerInsetMm,
  };
}

/**
 * Usable area of a sheet after margins. Negative results are clamped to zero and
 * reported by {@link validatePrintableArea} so callers can show an error.
 *
 * @param {{widthMm:number,heightMm:number,marginsMm:{top:number,right:number,bottom:number,left:number}}} paper
 * @returns {{xMm:number,yMm:number,widthMm:number,heightMm:number}}
 */
export function printableAreaMm(paper) {
  const xMm = paper.marginsMm.left;
  const yMm = paper.marginsMm.top;
  const widthMm = Math.max(0, paper.widthMm - paper.marginsMm.left - paper.marginsMm.right);
  const heightMm = Math.max(0, paper.heightMm - paper.marginsMm.top - paper.marginsMm.bottom);
  return { xMm, yMm, widthMm, heightMm };
}

/**
 * Rows x columns that fit a printable area at a fixed cell size and spacing.
 * Spacing sits between cells only, never against the margins.
 *
 * @param {number} areaWidthMm
 * @param {number} areaHeightMm
 * @param {number} cellWidthMm
 * @param {number} cellHeightMm
 * @param {number} horizontalSpacingMm
 * @param {number} verticalSpacingMm
 * @returns {{columns:number,rows:number,capacity:number,usedWidthMm:number,usedHeightMm:number}}
 */
export function gridCapacity(areaWidthMm, areaHeightMm, cellWidthMm, cellHeightMm, horizontalSpacingMm, verticalSpacingMm) {
  const fit = (available, cell, gap) => {
    if (cell <= 0 || available < cell) return { count: 0, used: 0 };
    const count = Math.floor((available + gap) / (cell + gap));
    return { count, used: count * cell + Math.max(0, count - 1) * gap };
  };
  const columns = fit(areaWidthMm, cellWidthMm, horizontalSpacingMm);
  const rows = fit(areaHeightMm, cellHeightMm, verticalSpacingMm);

  return {
    columns: columns.count,
    rows: rows.count,
    capacity: columns.count * rows.count,
    usedWidthMm: columns.used,
    usedHeightMm: rows.used,
  };
}

/**
 * Centres a box inside an area. `alignment` overrides one axis at a time so the
 * sheet can be pushed to a corner for guillotine trimming.
 *
 * @param {number} areaOriginMm
 * @param {number} areaSizeMm
 * @param {number} boxSizeMm
 * @param {'start'|'center'|'end'|'left'|'right'|'top'|'bottom'} alignment
 * @returns {number}
 */
export function alignAxis(areaOriginMm, areaSizeMm, boxSizeMm, alignment) {
  const slack = Math.max(0, areaSizeMm - boxSizeMm);
  switch (alignment) {
    case 'center':
    case 'middle':
      return areaOriginMm + slack / 2;
    case 'end':
    case 'right':
    case 'bottom':
      return areaOriginMm + slack;
    default:
      return areaOriginMm;
  }
}

/** @param {number} a @param {number} b @returns {number} */
function greatestCommonDivisor(a, b) {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/**
 * Reduces two lengths to a human ratio such as 35:45 -> "7:9". Falls back to a
 * decimal ratio for non-integer inputs.
 * @param {number} widthMm
 * @param {number} heightMm
 * @returns {string}
 */
export function aspectRatioLabel(widthMm, heightMm) {
  if (!(widthMm > 0) || !(heightMm > 0)) return '—';
  const scale = 100;
  const w = Math.round(widthMm * scale);
  const h = Math.round(heightMm * scale);
  const divisor = greatestCommonDivisor(w, h) || 1;
  const rw = w / divisor;
  const rh = h / divisor;
  if (rw <= 40 && rh <= 40) return `${rw}:${rh}`;
  return (widthMm / heightMm).toFixed(2);
}

/**
 * Cover/contain scaling of a source box into a frame box.
 * @param {number} sourceWidth
 * @param {number} sourceHeight
 * @param {number} frameWidth
 * @param {number} frameHeight
 * @param {'cover'|'contain'} [fit='cover']
 * @returns {{scale:number,width:number,height:number,offsetX:number,offsetY:number}}
 */
export function fitBox(sourceWidth, sourceHeight, frameWidth, frameHeight, fit = 'cover') {
  if (!(sourceWidth > 0) || !(sourceHeight > 0)) return { scale: 0, width: 0, height: 0, offsetX: 0, offsetY: 0 };
  const scaleX = frameWidth / sourceWidth;
  const scaleY = frameHeight / sourceHeight;
  const scale = fit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { scale, width, height, offsetX: (frameWidth - width) / 2, offsetY: (frameHeight - height) / 2 };
}

/**
 * Axis-aligned overlap test used by the layout self-check and by manual
 * placement guards. Touching edges do not count as overlap.
 * @param {{xMm:number,yMm:number,widthMm:number,heightMm:number}} a
 * @param {{xMm:number,yMm:number,widthMm:number,heightMm:number}} b
 * @param {number} [epsilon=0.001]
 * @returns {boolean}
 */
export function boxesOverlap(a, b, epsilon = 1e-3) {
  return (
    a.xMm + a.widthMm > b.xMm + epsilon &&
    b.xMm + b.widthMm > a.xMm + epsilon &&
    a.yMm + a.heightMm > b.yMm + epsilon &&
    b.yMm + b.heightMm > a.yMm + epsilon
  );
}

/** @param {{xMm:number,yMm:number,widthMm:number,heightMm:number}} box @param {{widthMm:number,heightMm:number}} area */
export function boxOverflowsArea(box, area) {
  return (
    box.xMm < area.xMm - 1e-6 ||
    box.yMm < area.yMm - 1e-6 ||
    box.xMm + box.widthMm > area.xMm + area.widthMm + 1e-6 ||
    box.yMm + box.heightMm > area.yMm + area.heightMm + 1e-6
  );
}
