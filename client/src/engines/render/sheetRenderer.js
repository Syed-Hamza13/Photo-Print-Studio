import { BORDER_MODE } from '@photoprint/shared';
import { renderRaster } from '../image/rasterService.js';
import { choosePlacementFormat } from './exportModel.js';

/**
 * Rasterises a whole sheet page to a canvas.
 *
 * This is the preview path (and the "Export image" path): it consumes the same
 * placements and the same per-photo pipeline as the PDF engine, so what the user
 * sees is built from print parameters, not from the screen preview's own pixels. The PDF
 * itself never goes through this module — it embeds the rasters directly at the
 * export DPI, which is why preview cost does not limit print quality.
 *
 * @module engines/render/sheetRenderer
 */

/** @returns {{x:number,y:number,width:number,height:number}} border stroke rect in mm */
export function borderRectMm(placement) {
  const border = placement.border ?? {};
  const thickness = Math.max(0, border.thicknessMm ?? 0);
  if (border.mode === BORDER_MODE.NONE || thickness <= 0) return null;

  const outset =
    border.mode === BORDER_MODE.OUTSIDE ? thickness / 2 : border.mode === BORDER_MODE.CENTER ? 0 : -thickness / 2;

  return {
    x: placement.xMm - outset,
    y: placement.yMm - outset,
    width: placement.widthMm + outset * 2,
    height: placement.heightMm + outset * 2,
  };
}

/**
 * @param {Object} input
 * @param {{widthMm:number,heightMm:number,placements:Object[]}} input.page
 * @param {number} input.dpi
 * @param {string} [input.backgroundColor]
 * @param {boolean} [input.drawBorders]
 * @param {boolean} [input.drawText]
 * @param {(placement:Object)=>Object} [input.getRasterRequest]
 * @param {{canvas:HTMLCanvasElement,context:CanvasRenderingContext2D}} input.target
 * @returns {Promise<{canvas:HTMLCanvasElement,drawn:number,skipped:number}>}
 */
export async function renderPageToCanvas(input) {
  const scale = input.dpi / 25.4;
  const { canvas, context } = input.target;
  const widthPx = Math.max(1, Math.round(input.page.widthMm * scale));
  const heightPx = Math.max(1, Math.round(input.page.heightMm * scale));

  canvas.width = widthPx;
  canvas.height = heightPx;

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = input.backgroundColor ?? '#ffffff';
  context.fillRect(0, 0, widthPx, heightPx);
  context.setTransform(scale, 0, 0, scale, 0, 0);

  let drawn = 0;
  let skipped = 0;

  for (const placement of input.page.placements) {
    if (!placement.assetId) {
      skipped += 1;
      drawMissingPhoto(context, placement);
      continue;
    }

    const format = choosePlacementFormat(placement, null);
    let raster;
    try {
      // One full-density raster in flight at a time; see the note in PdfDocument.
      // eslint-disable-next-line no-await-in-loop
      raster = await renderRaster({
        assetId: placement.assetId,
        crop: placement.crop,
        adjustments: placement.adjustments,
        widthMm: placement.widthMm,
        heightMm: placement.heightMm,
        dpi: input.dpi,
        background: placement.transparentBackground === false ? '#ffffff' : undefined,
        forceFormat: format.format,
      });
    } catch {
      skipped += 1;
      drawMissingPhoto(context, placement);
      continue;
    }

    // eslint-disable-next-line no-await-in-loop
    const image = await loadImage(raster.blob);
    context.drawImage(image, placement.xMm, placement.yMm, placement.widthMm, placement.heightMm);
    drawn += 1;

    if (input.drawText !== false) drawTexts(context, placement);
    if (input.drawBorders !== false) drawBorderRect(context, placement);
  }

  context.setTransform(1, 0, 0, 1, 0, 0);

  return { canvas, drawn, skipped };
}

function drawBorderRect(context, placement) {
  const rect = borderRectMm(placement);
  if (!rect) return;

  const border = placement.border;
  context.save();
  context.lineWidth = Math.max(0.05, border.thicknessMm);
  context.strokeStyle = border.color ?? '#000000';
  context.globalAlpha = border.opacity ?? 1;
  if (border.style === 'dashed') context.setLineDash([4, 3]);
  else if (border.style === 'dotted') context.setLineDash([0.6, 2]);
  else context.setLineDash([]);
  context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  context.restore();
}

/**
 * Canvas preview of the text that the PDF engine draws as vector text. The
 * context is already transformed to millimetres, so a font size in millimetre
 * units matches the printed cap height.
 */
function drawTexts(context, placement) {
  for (const text of placement.texts ?? []) {
    const size = text.fontSizeMm ?? 3;
    const weight = text.bold ? '700' : '400';
    const style = text.italic ? 'italic' : 'normal';
    const family = text.fontFamily === 'Times' ? 'serif' : text.fontFamily === 'Courier' ? 'monospace' : 'sans-serif';
    const align = text.align ?? 'left';
    const boxWidth = text.widthMm ?? placement.widthMm;
    const lineHeight = size * (text.lineHeight ?? 1.2);
    const color = text.color ?? '#000000';

    context.save();
    context.translate(placement.xMm + (text.xMm ?? 0), placement.yMm + (text.yMm ?? 0));
    if (text.rotationDeg) context.rotate((text.rotationDeg * Math.PI) / 180);
    context.font = `${style} ${weight} ${size}px ${family}`;
    context.textBaseline = 'top';

    const lines = String(text.content ?? '').split('\n');
    const anchorX = align === 'center' ? boxWidth / 2 : align === 'right' ? boxWidth : 0;

    if (!text.backgroundTransparent && text.backgroundColor) {
      context.fillStyle = text.backgroundColor;
      context.fillRect(0, 0, boxWidth, lineHeight * lines.length + size * 0.3);
    }

    context.fillStyle = color;
    context.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';

    lines.forEach((line, index) => {
      const y = index * lineHeight;
      context.fillText(line, anchorX, y);
      if (!text.underline) return;
      const measured = context.measureText(line).width;
      const startX = anchorX - (align === 'center' ? measured / 2 : align === 'right' ? measured : 0);
      context.beginPath();
      context.moveTo(startX, y + size * 1.05);
      context.lineTo(startX + measured, y + size * 1.05);
      context.lineWidth = Math.max(0.05, size * 0.06);
      context.strokeStyle = color;
      context.stroke();
    });

    context.restore();
  }
}

function drawMissingPhoto(context, placement) {
  context.save();
  context.fillStyle = '#e9ecf1';
  context.fillRect(placement.xMm, placement.yMm, placement.widthMm, placement.heightMm);
  context.strokeStyle = '#c7ced7';
  context.lineWidth = 0.15;
  context.strokeRect(placement.xMm, placement.yMm, placement.widthMm, placement.heightMm);
  context.restore();
}

function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Raster preview failed to decode'));
    };
    image.src = url;
  });
}
