import { degrees, rgb } from 'pdf-lib';
import { mmToPoints, pointsToMm } from '../measurement/index.js';
import { parseColour, toPdfColour } from './color.js';
import { resolveStandardFont } from './fonts.js';

/**
 * Renders text as vector glyphs so names, dates and IDs stay sharp at any zoom
 * and cost no raster resolution. Coordinates come from the text object's
 * millimetre box relative to its photo frame.
 *
 * @module engines/pdf/PdfTextRenderer
 */

const LINE_SPACING = 1.2;

/**
 * @param {PDFDocument} pdf
 * @param {Map<string,import('pdf-lib').PDFFont>} cache
 * @param {TextObject} text
 * @returns {Promise<import('pdf-lib').PDFFont>}
 */
export async function getFont(pdf, cache, text) {
  const font = resolveStandardFont(text.fontFamily, text.bold, text.italic);
  if (!cache.has(font)) cache.set(font, await pdf.embedFont(font));
  return cache.get(font);
}

/** @param {string} content @returns {string[]} */
export function splitLines(content) {
  return String(content ?? '').split(/\r?\n/);
}

/** Rotates a point around a centre, in PDF user space (y up). */
function rotatePoint(cx, cy, x, y, angleDeg) {
  if (!angleDeg) return { x, y };
  const radians = (angleDeg * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cosine - dy * sine, y: cy + dx * sine + dy * cosine };
}

/**
 * Draws one text box.
 *
 * @param {PDFPage} page
 * @param {PDFDocument} pdf
 * @param {Map} fontCache
 * @param {TextObject} text authored against the photo frame
 * @param {{xMm:number,yMm:number,widthMm:number,heightMm:number,pageHeightMm:number}} frame
 * @returns {Promise<{lines:number,widthPt:number,heightPt:number}>}
 */
export async function drawTextObject(page, pdf, fontCache, text, frame) {
  const font = await getFont(pdf, fontCache, text);
  const sizePt = mmToPoints(text.fontSizeMm);
  const boxWidthPt = mmToPoints(text.widthMm ?? frame.widthMm);
  const paddingPt = mmToPoints(text.paddingMm ?? 0);
  const lines = splitLines(text.content);
  const lineHeightPt = sizePt * LINE_SPACING;

  const frameOriginPt = {
    x: mmToPoints(frame.xMm),
    y: mmToPoints(frame.pageHeightMm - frame.yMm),
  };
  const boxTopPt = { x: frameOriginPt.x + mmToPoints(text.xMm), y: frameOriginPt.y - mmToPoints(text.yMm) };
  const boxHeightPt = lines.length * lineHeightPt + paddingPt * 2;

  const centre = {
    x: boxTopPt.x + boxWidthPt / 2,
    y: boxTopPt.y - boxHeightPt / 2,
  };

  if (!text.backgroundTransparent && text.backgroundColor) {
    drawBackground(page, boxTopPt, boxWidthPt, boxHeightPt, text, centre);
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineWidthPt = font.widthOfTextAtSize(line, sizePt);
    let lineStartX = paddingPt;
    if (text.align === 'center') lineStartX = (boxWidthPt - lineWidthPt) / 2;
    if (text.align === 'right') lineStartX = boxWidthPt - lineWidthPt - paddingPt;

    const local = { x: boxTopPt.x + lineStartX, y: boxTopPt.y - paddingPt - sizePt - index * lineHeightPt };
    const anchor = rotatePoint(centre.x, centre.y, local.x, local.y, text.rotationDeg);

    const colour = toPdfColour(parseColour(text.color));
    page.drawText(line, {
      x: anchor.x,
      y: anchor.y,
      size: sizePt,
      font,
      color: rgb(colour.r, colour.g, colour.b),
      opacity: colour.opacity,
    });

    if (text.underline && line) {
      const angle = ((text.rotationDeg ?? 0) * Math.PI) / 180;
      const baselineDrop = sizePt * 0.12;
      const start = { x: anchor.x, y: anchor.y - baselineDrop };
      page.drawLine({
        start,
        end: { x: start.x + Math.cos(angle) * lineWidthPt, y: start.y - Math.sin(angle) * lineWidthPt },
        thickness: Math.max(0.4, sizePt / 18),
        color: rgb(colour.r, colour.g, colour.b),
        opacity: colour.opacity,
      });
    }
  }

  return { lines: lines.length, widthPt: boxWidthPt, heightPt: boxHeightPt };
}

/**
 * Background plate. Unrotated boxes use the primitive rectangle; a rotated box is
 * emitted as a centred SVG path so the plate tracks the text.
 */
function drawBackground(page, boxTopPt, boxWidthPt, boxHeightPt, text, centre) {
  const fill = toPdfColour(parseColour(text.backgroundColor));
  const options = { color: rgb(fill.r, fill.g, fill.b), opacity: fill.opacity };

  if (!text.rotationDeg) {
    page.drawRectangle({
      ...options,
      x: boxTopPt.x,
      y: boxTopPt.y - boxHeightPt,
      width: boxWidthPt,
      height: boxHeightPt,
    });
    return;
  }

  const halfW = boxWidthPt / 2;
  const halfH = boxHeightPt / 2;
  page.drawSvgPath(`M ${-halfW} ${-halfH} L ${halfW} ${-halfH} L ${halfW} ${halfH} L ${-halfW} ${halfH} Z`, {
    ...options,
    x: centre.x,
    y: centre.y,
    rotate: degrees(text.rotationDeg),
  });
}

/** Width in millimetres a rendered line occupies at a given size. */
export function textWidthMm(line, font, sizeMm) {
  return pointsToMm(font.widthOfTextAtSize(String(line ?? ''), mmToPoints(sizeMm)));
}
