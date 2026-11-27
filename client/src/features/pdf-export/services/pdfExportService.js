import { buildExportDocument } from '../../../engines/render/exportModel.js';
import { createPdf } from '../../../engines/pdf/PdfDocument.js';
import { describeExport } from '../../../engines/pdf/PdfValidator.js';
import { provideExportRaster } from '../../../engines/image/rasterService.js';
import { renderPageToCanvas } from '../../../engines/render/sheetRenderer.js';
import { canvasToBlob } from '../../../engines/image/canvas.js';
import { getAssetEntry } from '../../../engines/image/assetRegistry.js';
import { toPhotoPrintError } from '../../../utils/errors.js';

/**
 * Drives the two export paths from the same document model.
 *
 * PDF: physical page size + per-photo rasters at the chosen DPI.
 * PNG: whole sheet rasterised at the chosen DPI.
 * Neither reads the editor canvas.
 *
 * @module features/pdf-export/services/pdfExportService
 */

/**
 * @param {Object} input
 * @param {Project} input.project
 * @param {LayoutResult} input.layout
 * @param {{dpi:number,cropMarks?:boolean,printGuide?:boolean,calibration?:boolean,jpegQuality?:number,forceFormat?:('png'|'jpeg'|null),vectorText?:boolean}} input.options
 * @param {(stage:{progress:number,stage:string})=>void} [input.onProgress]
 * @returns {Promise<{bytes:Uint8Array,report:Object,issues:Object[],summary:string[]}>}
 */
export async function exportPdf({ project, layout, options, onProgress }) {
  const document = buildExportDocument({
    project,
    layout,
    getAsset: (assetId) => getAssetEntry(assetId)?.meta ?? project.assets?.[assetId] ?? null,
    options,
  });

  const totalPlacements = document.pages.reduce((sum, page) => sum + page.placements.length, 0);
  let done = 0;

  const result = await createPdf(document, {
    rasterProvider: async (placement, context) => {
      const raster = await provideExportRaster(placement, context);
      done += 1;
      onProgress?.({ progress: done / Math.max(1, totalPlacements), stage: 'Rendering photos at full resolution' });
      return raster;
    },
    onProgress: (_page, _total, stage) => onProgress?.({ progress: 0.97, stage }),
  });

  onProgress?.({ progress: 1, stage: 'Validating page dimensions' });

  return {
    bytes: result.bytes,
    document,
    report: result.report,
    issues: result.issues,
    summary: describeExport(result),
  };
}

/**
 * Single sheet page as a PNG at the export density.
 * @returns {Promise<{blob:Blob,bytes:Uint8Array,widthPx:number,heightPx:number}>}
 */
export async function exportSheetImage({ project, layout, options, pageIndex = 0 }) {
  const page = layout.pages[Math.max(0, Math.min(pageIndex, layout.pages.length - 1))];
  if (!page) throw toPhotoPrintError(new Error('No pages to export'));

  const dpi = Math.round(options.dpi ?? project.dpi ?? 300);
  const canvas = createSheetCanvas();

  await renderPageToCanvas({
    page,
    dpi,
    backgroundColor: project.paper.backgroundColor,
    drawBorders: true,
    drawText: true,
    target: { canvas, context: canvas.getContext('2d', { willReadFrequently: false }) },
  });

  const blob = await canvasToBlob(canvas, { format: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());

  return { blob, bytes, widthPx: canvas.width, heightPx: canvas.height };
}

function createSheetCanvas() {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(1, 1);
  return document.createElement('canvas');
}

/** Filename without spaces, so download managers and printers behave. */
export function exportFileName(projectName, suffix, extension) {
  const base = String(projectName || 'photoprint-sheet')
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
  return `${base}${suffix}.${extension}`;
}
