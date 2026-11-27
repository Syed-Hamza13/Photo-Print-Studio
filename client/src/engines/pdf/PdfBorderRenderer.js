import { rgb } from 'pdf-lib';
import { BORDER_MODE, BORDER_STYLE } from '@photoprint/shared';
import { mmToPoints } from '../measurement/index.js';
import { parseColour, toPdfColour } from './color.js';

/**
 * Borders are drawn as vector strokes, so their thickness is exact in
 * millimetres and they stay crisp at any zoom.
 *
 * The three modes differ only in where the stroke path sits, which is what keeps
 * the declared photo size untouched for `inside` and grows the reserved footprint
 * for `outside`:
 *
 *   inside  -> path inset by t/2          (band fully inside the photo)
 *   center  -> path on the photo edge     (half in, half out)
 *   outside -> path outset by t/2         (band fully outside the photo)
 *
 * @module engines/pdf/PdfBorderRenderer
 */

const DASH_BY_STYLE = {
  [BORDER_STYLE.SOLID]: undefined,
  [BORDER_STYLE.DASHED]: [4, 3],
  [BORDER_STYLE.DOTTED]: [0.8, 2.4],
};

/**
 * @param {PDFPage} page
 * @param {ExportPlacement} placement
 * @param {number} pageHeightMm
 * @returns {{x:number,y:number,width:number,height:number,thicknessPt:number}|null}
 */
export function drawBorder(page, placement, pageHeightMm) {
  const border = placement.border;
  if (!border || border.mode === BORDER_MODE.NONE) return null;

  const thicknessMm = border.thicknessMm ?? 0;
  if (thicknessMm <= 0) return null;

  const thicknessPt = mmToPoints(thicknessMm);
  const insetPt = border.mode === BORDER_MODE.INSIDE ? thicknessPt / 2 : border.mode === BORDER_MODE.OUTSIDE ? -thicknessPt / 2 : 0;

  const x = mmToPoints(placement.xMm) + insetPt;
  const width = mmToPoints(placement.widthMm) - insetPt * 2;
  const height = mmToPoints(placement.heightMm) - insetPt * 2;
  const y = mmToPoints(pageHeightMm - placement.yMm - placement.heightMm) + insetPt;

  const colour = toPdfColour(parseColour(border.color), border.opacity ?? 1);

  page.drawRectangle({
    x,
    y,
    width,
    height,
    borderColor: rgb(colour.r, colour.g, colour.b),
    borderOpacity: colour.opacity,
    borderWidth: Math.max(0.1, thicknessPt),
    borderDashArray: DASH_BY_STYLE[border.style] ?? undefined,
    borderLineCap: 0,
  });

  return { x, y, width, height, thicknessPt };
}

/**
 * The rectangle a placement actually occupies on the sheet, in millimetres from the
 * page's top-left: the declared photo box widened by an outside or centre border.
 *
 * @param {ExportPlacement} placement
 * @returns {{x:number,y:number,w:number,h:number}}
 */
export function footprintRectMm(placement) {
  const inset = placement.outerInsetMm ?? 0;
  return {
    x: placement.footprintXMm ?? placement.xMm - inset,
    y: placement.footprintYMm ?? placement.yMm - inset,
    w: placement.footprintWidthMm ?? placement.widthMm + inset * 2,
    h: placement.footprintHeightMm ?? placement.heightMm + inset * 2,
  };
}

const CONTACT_EPS = 0.001;

/**
 * How far a tick may run from `x` along `dir` before it would land on another
 * photo's footprint, or leave the sheet. A gutter of 2 mm therefore allows a
 * 1 mm tick, not the nominal 3 mm one.
 */
function clearanceX(x, y, dir, blockers, sheetWidthMm) {
  let room = dir > 0 ? sheetWidthMm - x : x;
  for (const r of blockers) {
    if (y < r.y - CONTACT_EPS || y > r.y + r.h + CONTACT_EPS) continue;
    if (dir > 0 && r.x >= x - CONTACT_EPS) room = Math.min(room, r.x - x);
    else if (dir < 0 && r.x + r.w <= x + CONTACT_EPS) room = Math.min(room, x - (r.x + r.w));
  }
  return Math.max(0, room);
}

function clearanceY(y, x, dir, blockers, sheetHeightMm) {
  let room = dir > 0 ? sheetHeightMm - y : y;
  for (const r of blockers) {
    if (x < r.x - CONTACT_EPS || x > r.x + r.w + CONTACT_EPS) continue;
    if (dir > 0 && r.y >= y - CONTACT_EPS) room = Math.min(room, r.y - y);
    else if (dir < 0 && r.y + r.h <= y + CONTACT_EPS) room = Math.min(room, y - (r.y + r.h));
  }
  return Math.max(0, room);
}

/** A tick shorter than this is a smudge, not a guide, so the corner is left clean. */
const MIN_TICK_MM = 1;

/**
 * Trim/crop marks for one photo, drawn just outside its reserved footprint so a
 * guillotine operator can cut on the photo edge.
 *
 * Every tick is clamped to the space that is actually free beside the frame. Without
 * that, a 3 mm mark beside a 2 mm gutter prints on top of the neighbouring photograph
 * — a black line across the next person's face — which the export dialog explicitly
 * promises will not happen.
 *
 * @param {PDFPage} page
 * @param {ExportPlacement} placement
 * @param {number} pageHeightMm
 * @param {{lengthMm?:number,gapMm?:number,colour?:string,blockingMm?:Array<{x:number,y:number,w:number,h:number}>,sheetWidthMm?:number,sheetHeightMm?:number}} [options]
 */
export function drawCropMarks(page, placement, pageHeightMm, options = {}) {
  const lengthMm = options.lengthMm ?? 3;
  const gapMm = options.gapMm ?? 1;
  const colour = toPdfColour(parseColour(options.colour ?? '#000000'));
  const sheetWidthMm = options.sheetWidthMm ?? Infinity;
  const sheetHeightMm = options.sheetHeightMm ?? pageHeightMm;
  const self = footprintRectMm(placement);
  const blockers = (options.blockingMm ?? []).filter((r) => r !== self);

  const corners = [
    { x: self.x, y: self.y, dx: -1, dy: -1 },
    { x: self.x + self.w, y: self.y, dx: 1, dy: -1 },
    { x: self.x, y: self.y + self.h, dx: -1, dy: 1 },
    { x: self.x + self.w, y: self.y + self.h, dx: 1, dy: 1 },
  ];
  const pt = (valueMm) => mmToPoints(valueMm);

  for (const corner of corners) {
    const roomX = clearanceX(corner.x, corner.y, corner.dx, blockers, sheetWidthMm);
    const roomY = clearanceY(corner.y, corner.x, corner.dy, blockers, sheetHeightMm);
    const tickX = roomX >= gapMm + MIN_TICK_MM ? Math.min(lengthMm, roomX - gapMm) : 0;
    const tickY = roomY >= gapMm + MIN_TICK_MM ? Math.min(lengthMm, roomY - gapMm) : 0;

    if (tickX > 0) {
      page.drawLine({
        start: { x: pt(corner.x + corner.dx * gapMm), y: pt(pageHeightMm - corner.y) },
        end: { x: pt(corner.x + corner.dx * (gapMm + tickX)), y: pt(pageHeightMm - corner.y) },
        color: rgb(colour.r, colour.g, colour.b),
        thickness: 0.5,
      });
    }
    if (tickY > 0) {
      page.drawLine({
        start: { x: pt(corner.x), y: pt(pageHeightMm - (corner.y + corner.dy * gapMm)) },
        end: { x: pt(corner.x), y: pt(pageHeightMm - (corner.y + corner.dy * (gapMm + tickY))) },
        color: rgb(colour.r, colour.g, colour.b),
        thickness: 0.5,
      });
    }
  }
}
