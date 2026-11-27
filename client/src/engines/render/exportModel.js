import { DEFAULT_ADJUSTMENTS, DEFAULT_BORDER, DEFAULT_CROP } from '@photoprint/shared';
import { assessResolution, photoFootprintMm, mmToPixels } from '../measurement/index.js';

/**
 * Builds the export document model: the single input the PDF engine consumes.
 *
 * It is assembled from the layout result, the immutable source assets and the
 * stored editing parameters. Nothing here reads the on-screen preview, which is why
 * the exported sheet cannot inherit preview resolution.
 *
 * @module engines/render/exportModel
 */

const identityTextDefaults = {
  fontFamily: 'Helvetica',
  fontSizeMm: 3,
  bold: false,
  italic: false,
  underline: false,
  color: '#000000',
  backgroundColor: '#ffffff',
  backgroundTransparent: true,
  align: 'center',
  rotationDeg: 0,
  paddingMm: 0.4,
};

/**
 * @typedef {Object} ExportPlacement
 * @property {string} key
 * @property {string} assetId
 * @property {number} pageIndex
 * @property {number} xMm photo top-left on the sheet
 * @property {number} yMm
 * @property {number} widthMm
 * @property {number} heightMm
 * @property {number} targetWidthPx raster width the provider must produce
 * @property {number} targetHeightPx
 * @property {CropParams} crop
 * @property {AdjustmentSet} adjustments
 * @property {BorderParams} border
 * @property {TextObject[]} texts
 * @property {boolean} preserveAlpha
 * @property {{level:string,dpi:number,message:string}} resolution
 */

/**
 * @typedef {Object} ExportDocument
 * @property {string} projectName
 * @property {number} dpi
 * @property {number} pageWidthMm
 * @property {number} pageHeightMm
 * @property {string} backgroundColor
 * @property {ExportPage[]} pages
 * @property {Object} options
 */

/**
 * @param {Object} input
 * @param {Project} input.project serialisable project state
 * @param {LayoutResult} input.layout
 * @param {(assetId:string)=>PhotoAsset} input.getAsset
 * @param {{crop?:Object,adjustments?:Object,border?:Object,texts?:Object[]}} [input.globalEdits]
 * @param {{dpi?:number,cropMarks?:boolean,printGuide?:boolean,calibration?:boolean,jpegQuality?:number,forceFormat?:'png'|'jpeg'}} [input.options]
 * @returns {ExportDocument}
 */
export function buildExportDocument(input) {
  const dpi = Math.round(input.options?.dpi ?? input.project.dpi ?? 300);
  const globalEdits = input.globalEdits ?? {};

  const pages = (input.layout.pages ?? []).map((page) => ({
    index: page.index,
    widthMm: page.widthMm,
    heightMm: page.heightMm,
    placements: page.placements.map((placement) => {
      const asset = input.getAsset(placement.assetId);
      const crop = { ...DEFAULT_CROP, ...(globalEdits.crop ?? {}), ...(placement.crop ?? {}) };
      const adjustments = { ...DEFAULT_ADJUSTMENTS, ...(globalEdits.adjustments ?? {}), ...(placement.adjustments ?? {}) };
      const border = { ...DEFAULT_BORDER, ...(globalEdits.border ?? {}), ...(placement.border ?? {}) };
      const texts = (placement.texts ?? globalEdits.texts ?? []).map((text) => ({ ...identityTextDefaults, ...text }));

      const widthMm = placement.widthMm;
      const heightMm = placement.heightMm;
      const targetWidthPx = mmToPixels(widthMm, dpi);
      const targetHeightPx = mmToPixels(heightMm, dpi);

      const cropPixelsWide = asset ? crop.width * asset.widthPx : 0;
      const rotated = crop.rotationDeg % 180 !== 0;
      const availablePixels = asset ? (rotated ? crop.width * asset.heightPx : cropPixelsWide) : 0;

      return {
        key: placement.key,
        assetId: placement.assetId,
        pageIndex: placement.pageIndex,
        xMm: placement.xMm,
        yMm: placement.yMm,
        widthMm,
        heightMm,
        footprintWidthMm: placement.footprintWidthMm,
        footprintHeightMm: placement.footprintHeightMm,
        outerInsetMm: placement.outerInsetMm,
        targetWidthPx,
        targetHeightPx,
        crop,
        adjustments,
        border,
        texts,
        preserveAlpha: Boolean(asset?.hasAlpha) && placement.transparentBackground !== false,
        resolution: assessResolution(availablePixels, widthMm, dpi),
        assetMeta: asset ? { widthPx: asset.widthPx, heightPx: asset.heightPx, mimeType: asset.mimeType } : null,
      };
    }),
  }));

  const warnings = [];
  for (const page of pages) {
    for (const placement of page.placements) {
      if (placement.resolution.level !== 'ok') {
        warnings.push({
          severity: placement.resolution.level,
          code: 'resolution',
          groupId: placement.assetId,
          message: `Photo ${placement.key}: ${placement.resolution.message}`,
        });
      }
    }
  }

  return {
    projectName: input.project.name ?? 'PhotoPrint sheet',
    dpi,
    pageWidthMm: input.layout.page?.widthMm ?? input.project.paper.widthMm,
    pageHeightMm: input.layout.page?.heightMm ?? input.project.paper.heightMm,
    backgroundColor: input.project.paper.backgroundColor ?? '#ffffff',
    pages,
    options: {
      cropMarks: Boolean(input.options?.cropMarks),
      printGuide: Boolean(input.options?.printGuide),
      calibration: input.options?.calibration ?? 0,
      jpegQuality: input.options?.jpegQuality ?? 0.95,
      forceFormat: input.options?.forceFormat ?? null,
      bleedMm: input.options?.bleedMm ?? 0,
      vectorText: input.options?.vectorText !== false,
    },
    issues: warnings,
    layout: {
      pageCount: pages.length,
      placedCount: input.layout.placements?.length ?? 0,
      columns: input.layout.columns,
      rows: input.layout.rowsPerColumn,
    },
  };
}

/**
 * Format decision for one placement: transparency must survive, so PNG is used
 * whenever alpha is meaningful. JPEG is only chosen for opaque sources, which
 * avoids a blanket lossy conversion of every upload.
 *
 * @param {ExportPlacement} placement
 * @param {'png'|'jpeg'|null} forceFormat
 * @returns {{format:'png'|'jpeg',mimeType:string}}
 */
export function choosePlacementFormat(placement, forceFormat) {
  if (forceFormat === 'png') return { format: 'png', mimeType: 'image/png' };
  if (forceFormat === 'jpeg') return { format: 'jpeg', mimeType: 'image/jpeg' };
  if (placement.preserveAlpha) return { format: 'png', mimeType: 'image/png' };
  return { format: 'jpeg', mimeType: 'image/jpeg' };
}

export { photoFootprintMm };
