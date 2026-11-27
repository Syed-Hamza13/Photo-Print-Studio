import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { mmToPoints, pointsToMm } from '../../measurement/index.js';
import { createPdf } from '../PdfDocument.js';
import { expectedRasterSize } from '../PdfImageRenderer.js';
import { describeExport } from '../PdfValidator.js';
import {
  createRecordingProvider,
  makeExportDocument,
  mediaBoxOf,
  strokedLinesMm,
} from './helpers.js';

/**
 * Programmatic print-accuracy contract from the specification. These run in Node
 * against real PDF bytes, so they gate the export path without a browser.
 */

async function exportPdf(exportDocument, provider) {
  const result = await createPdf(exportDocument, { rasterProvider: provider?.provider ?? (() => {}) });
  const pdf = await PDFDocument.load(result.bytes);
  return { ...result, pdf };
}

describe('PDF page dimensions', () => {
  it('writes A4 portrait as 595.276 x 841.890 points', async () => {
    const { pdf, issues } = await exportPdf(makeExportDocument(), createRecordingProvider());
    expect(mediaBoxOf(pdf.getPage(0))).toEqual({
      width: expect.closeTo(595.2755905511811, 6),
      height: expect.closeTo(841.8897637795276, 6),
    });
    expect(issues).toEqual([]);
  });

  it('writes A4 landscape as 841.890 x 595.276 points', async () => {
    const { pdf, issues } = await exportPdf(
      makeExportDocument({ pageWidthMm: 297, pageHeightMm: 210 }),
      createRecordingProvider(),
    );
    expect(mediaBoxOf(pdf.getPage(0))).toEqual({
      width: expect.closeTo(841.8897637795276, 6),
      height: expect.closeTo(595.2755905511811, 6),
    });
    expect(issues).toEqual([]);
  });

  it('writes A3 portrait as 841.890 x 1190.551 points', async () => {
    const { pdf } = await exportPdf(
      makeExportDocument({ pageWidthMm: 297, pageHeightMm: 420 }),
      createRecordingProvider(),
    );
    expect(mediaBoxOf(pdf.getPage(0))).toEqual({
      width: expect.closeTo(841.8897637795276, 6),
      height: expect.closeTo(1190.5511811023623, 6),
    });
  });

  it('writes A3 landscape as 1190.551 x 841.890 points', async () => {
    const { pdf } = await exportPdf(
      makeExportDocument({ pageWidthMm: 420, pageHeightMm: 297 }),
      createRecordingProvider(),
    );
    expect(mediaBoxOf(pdf.getPage(0))).toEqual({
      width: expect.closeTo(1190.5511811023623, 6),
      height: expect.closeTo(841.8897637795276, 6),
    });
  });

  it('writes an arbitrary custom sheet exactly', async () => {
    const widthMm = 127.5;
    const heightMm = 172.25;
    const { pdf } = await exportPdf(
      makeExportDocument({ pageWidthMm: widthMm, pageHeightMm: heightMm }),
      createRecordingProvider(),
    );
    const box = mediaBoxOf(pdf.getPage(0));
    expect(box.width).toBeCloseTo(mmToPoints(widthMm), 6);
    expect(box.height).toBeCloseTo(mmToPoints(heightMm), 6);
  });
});

describe('PDF raster resolution', () => {
  it('asks for 413 x 531 px for a 35 x 45 mm photo at 300 DPI', () => {
    expect(expectedRasterSize({ widthMm: 35, heightMm: 45 }, 300)).toEqual({ widthPx: 413, heightPx: 531 });
  });

  it('asks for 827 x 1063 px for a 35 x 45 mm photo at 600 DPI', () => {
    expect(expectedRasterSize({ widthMm: 35, heightMm: 45 }, 600)).toEqual({ widthPx: 827, heightPx: 1063 });
  });

  it('requests the target raster size from the provider', async () => {
    const provider = createRecordingProvider();
    const document = makeExportDocument({ dpi: 600 });
    document.pages[0].placements[0].targetWidthPx = 827;
    document.pages[0].placements[0].targetHeightPx = 1063;
    await exportPdf(document, provider);
    expect(provider.requests).toEqual([{ key: 'p0', widthMm: 35, heightMm: 45 }]);
  });

  it('embeds a PNG so alpha survives, and reports true 300 DPI', async () => {
    const { report } = await exportPdf(makeExportDocument(), createRecordingProvider());
    expect(report.images[0].format).toBe('png');
    expect(report.images[0].widthPx).toBe(413);
    expect(report.images[0].effectiveDpi).toBeCloseTo(299.7, 0);
  });

  it('embeds JPEG for an opaque photo instead of converting everything to PNG', async () => {
    const document = makeExportDocument();
    document.pages[0].placements[0].preserveAlpha = false;
    const { report } = await exportPdf(document, createRecordingProvider());
    expect(report.images[0].format).toBe('jpeg');
  });
});

describe('PDF multipage and optional content', () => {
  it('produces one PDF page per layout page', async () => {
    const document = makeExportDocument();
    document.pages = [0, 1, 2].map((index) => ({
      index,
      widthMm: 210,
      heightMm: 297,
      placements: [{ ...document.pages[0].placements[0], key: `p${index}`, pageIndex: index }],
    }));
    const { pdf, issues } = await exportPdf(document, createRecordingProvider());
    expect(pdf.getPageCount()).toBe(3);
    expect(issues).toEqual([]);
  });

  it('appends a calibration page when requested and counts it correctly', async () => {
    const document = makeExportDocument();
    document.options.printGuide = true;
    const { pdf, issues, report } = await exportPdf(document, createRecordingProvider());
    expect(pdf.getPageCount()).toBe(2);
    expect(report.sheetPages).toBe(1);
    expect(issues).toEqual([]);
  });

  it('draws crop marks without changing the page size', async () => {
    const document = makeExportDocument();
    document.options.cropMarks = true;
    const { pdf } = await exportPdf(document, createRecordingProvider());
    expect(mediaBoxOf(pdf.getPage(0)).width).toBeCloseTo(mmToPoints(210), 6);
    expect(strokedLinesMm(pdf, 0).length).toBeGreaterThan(0);
  });

  it('keeps every crop mark out of the neighbouring photo at a 2 mm gutter', async () => {
    // Columns 35 mm wide with a 2 mm gap: a nominal 3 mm tick would run 2 mm into
    // the next photograph, so the free gutter has to cap it.
    const base = makeExportDocument().pages[0].placements[0];
    const placements = [13.5, 50.5].map((xMm, i) => ({
      ...base,
      key: `p${i}`,
      xMm,
      yMm: 10,
    }));
    const document = makeExportDocument({ placements });
    document.options.cropMarks = true;
    const { pdf } = await exportPdf(document, createRecordingProvider());

    const lines = strokedLinesMm(pdf, 0);
    expect(lines.length).toBeGreaterThan(0);

    const interiors = placements.map((p) => ({ x: p.xMm, y: p.yMm, w: p.widthMm, h: p.heightMm }));
    const insideSomeone = lines.filter((l) => {
      const steps = 20;
      for (let s = 0; s <= steps; s += 1) {
        const x = l.x1 + ((l.x2 - l.x1) * s) / steps;
        const y = l.y1 + ((l.y2 - l.y1) * s) / steps;
        // A mark lying on a trim line is the point of a trim mark; ink strictly
        // inside another photo is not.
        if (interiors.some((r) => x > r.x + 0.01 && x < r.x + r.w - 0.01 && y > r.y + 0.01 && y < r.y + r.h - 0.01)) {
          return true;
        }
      }
      return false;
    });
    expect(insideSomeone).toEqual([]);

    // Not merely "no ink inside": the tick that faces the gutter must actually have
    // been shortened to fit it. A horizontal mark beside a 2 mm gutter with a 1 mm
    // stand-off has 1 mm of room, and the outer ticks keep their full 3 mm.
    const horizontal = lines
      .filter((l) => Math.abs(l.y1 - l.y2) < 0.001)
      .map((l) => Math.abs(l.x2 - l.x1))
      .sort((a, b) => a - b);
    expect(horizontal[0]).toBeCloseTo(1, 6);
    expect(horizontal[horizontal.length - 1]).toBeCloseTo(3, 6);

    const page = pdf.getPage(0);
    const { width, height } = mediaBoxOf(page);
    const offSheet = lines.filter(
      (l) => l.x1 < -0.01 || l.x2 < -0.01 || l.y1 < -0.01 || l.y2 < -0.01
        || l.x1 > pointsToMm(width) + 0.01 || l.x2 > pointsToMm(width) + 0.01
        || l.y1 > pointsToMm(height) + 0.01 || l.y2 > pointsToMm(height) + 0.01,
    );
    expect(offSheet).toEqual([]);
  });

  it('renders vector text and a border without rasterising them', async () => {
    const document = makeExportDocument();
    const placement = document.pages[0].placements[0];
    placement.border = { mode: 'outside', thicknessMm: 2, color: '#000000', opacity: 1, style: 'solid' };
    placement.texts = [
      {
        id: 't1',
        content: 'Eklavya\n2026-11-26',
        fontFamily: 'Helvetica',
        fontSizeMm: 3,
        bold: true,
        italic: false,
        underline: true,
        color: '#112233',
        backgroundColor: '#ffee00',
        backgroundTransparent: false,
        align: 'center',
        xMm: 0,
        yMm: 46,
        widthMm: 35,
        rotationDeg: 0,
        paddingMm: 0.4,
      },
    ];
    const { report, issues, pdf } = await exportPdf(document, createRecordingProvider());
    expect(report.vectorTextCount).toBe(1);
    expect(report.borderCount).toBe(1);
    expect(issues).toEqual([]);
    expect(pdf.getPage(0).getMediaBox().height).toBeCloseTo(mmToPoints(297), 6);
  });
});

describe('PDF validation failures', () => {
  it('flags a page whose media box does not match the sheet', async () => {
    const document = makeExportDocument();
    const provider = createRecordingProvider();
    const result = await createPdf(document, { rasterProvider: provider.provider });
    const tampered = await PDFDocument.load(result.bytes);
    tampered.getPage(0).setSize(tampered.getPage(0).getWidth() - 20, tampered.getPage(0).getHeight());
    const bytes = await tampered.save();

    const { validatePdfOutput } = await import('../PdfValidator.js');
    const issues = await validatePdfOutput(bytes, document, result.report);
    expect(issues.some((issue) => issue.code === 'pdf-media-box')).toBe(true);
  });

  it('refuses to export an empty layout', async () => {
    const document = makeExportDocument();
    document.pages = [];
    await expect(createPdf(document, { rasterProvider: () => {} })).rejects.toThrow(/no pages/i);
  });

  it('summarises an export for the UI', async () => {
    const { report, issues } = await exportPdf(makeExportDocument(), createRecordingProvider());
    const lines = describeExport({ report, issues });
    expect(lines[0]).toMatch(/210 x 297 mm/);
    expect(lines.join('\n')).toMatch(/Validation passed/);
  });
});
