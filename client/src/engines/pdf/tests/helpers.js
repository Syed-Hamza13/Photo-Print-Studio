import sharp from 'sharp';
import { PDFArray, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { mmToPixels, pointsToMm } from '../../measurement/index.js';

/**
 * Test fixtures. Rasters are produced by sharp so the PDF engine embeds real
 * PNG/JPEG bytes with IHDR dimensions the validator can be checked against.
 */

/**
 * @param {number} widthPx
 * @param {number} heightPx
 * @param {{format?:'png'|'jpeg',colour?:string}} [options]
 * @returns {Promise<{bytes:Uint8Array,format:'png'|'jpeg',widthPx:number,heightPx:number}>}
 */
export async function createRaster(widthPx, heightPx, options = {}) {
  const format = options.format ?? 'png';
  const image = sharp({
    create: {
      width: widthPx,
      height: heightPx,
      channels: 4,
      background: options.colour ?? '#8899aa',
    },
  });
  const encoded = format === 'jpeg' ? image.jpeg({ quality: 95 }) : image.png();
  const buffer = await encoded.toBuffer();

  return { bytes: new Uint8Array(buffer), format, widthPx, heightPx };
}

/** A provider that answers with correctly sized rasters and records what it was asked for. */
export function createRecordingProvider() {
  const requests = [];
  return {
    requests,
    async provider(placement) {
      requests.push({
        key: placement.key,
        widthMm: placement.widthMm,
        heightMm: placement.heightMm,
      });
      return createRaster(placement.targetWidthPx, placement.targetHeightPx, {
        format: placement.preserveAlpha ? 'png' : 'jpeg',
      });
    },
  };
}

/**
 * Minimal hand-built export document — used by the pure PDF tests so they assert
 * the writer in isolation from the layout engine.
 */
export function makeExportDocument(overrides = {}) {
  const dpi = overrides.dpi ?? 300;
  const pageWidthMm = overrides.pageWidthMm ?? 210;
  const pageHeightMm = overrides.pageHeightMm ?? 297;
  const placements = overrides.placements ?? [
    {
      key: 'p0',
      assetId: 'a1',
      pageIndex: 0,
      xMm: 10,
      yMm: 10,
      widthMm: 35,
      heightMm: 45,
      footprintWidthMm: 35,
      footprintHeightMm: 45,
      outerInsetMm: 0,
      targetWidthPx: mmToPixels(35, dpi),
      targetHeightPx: mmToPixels(45, dpi),
      border: { mode: 'none', thicknessMm: 0 },
      texts: [],
      preserveAlpha: true,
      crop: { x: 0, y: 0, width: 1, height: 1, rotationDeg: 0, flipX: false, flipY: false, fit: 'cover' },
      adjustments: {},
      resolution: { level: 'ok', dpi: 300, message: '' },
    },
  ];

  return {
    projectName: 'Test sheet',
    dpi,
    pageWidthMm,
    pageHeightMm,
    backgroundColor: '#ffffff',
    pages: [{ index: 0, widthMm: pageWidthMm, heightMm: pageHeightMm, placements }],
    options: { cropMarks: false, printGuide: false, calibration: 0, jpegQuality: 0.95, forceFormat: null, vectorText: true },
    issues: [],
    layout: { pageCount: 1, placedCount: placements.length },
  };
}

/** MediaBox of a page in points. */
export function mediaBoxOf(page) {
  const box = page.getMediaBox();
  return { width: box.width, height: box.height };
}

/**
 * Every stroked line the page actually draws, read back from its content stream in
 * millimetres from the top-left. Used to prove where ink lands rather than trusting
 * the writer's own arithmetic.
 */
export function strokedLinesMm(pdf, pageIndex) {
  const page = pdf.getPage(pageIndex);
  const ctx = page.node.context;
  const contents = ctx.lookup(page.node.get(PDFName.of('Contents')));
  const list = (contents instanceof PDFArray ? contents.asArray().map((c) => ctx.lookup(c)) : [contents])
    .filter((c) => c instanceof PDFRawStream);
  const text = list
    .map((c) => Buffer.from(decodePDFRawStream(c).decode()).toString('latin1'))
    .join('\n');

  const heightMm = pointsToMm(page.getMediaBox().height);
  const lines = [];
  let cursor = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    const move = line.match(/^([-\d.]+) ([-\d.]+) m$/);
    const stroke = line.match(/^([-\d.]+) ([-\d.]+) l$/);
    if (move) cursor = { x: pointsToMm(Number(move[1])), y: heightMm - pointsToMm(Number(move[2])) };
    else if (stroke && cursor) {
      lines.push({
        x1: cursor.x,
        y1: cursor.y,
        x2: pointsToMm(Number(stroke[1])),
        y2: heightMm - pointsToMm(Number(stroke[2])),
      });
      cursor = null;
    }
  }
  return lines;
}
