import { ORIENTATION } from '@photoprint/shared';
import { computeLayout } from '../../../engines/layout/layoutEngine.js';
import { effectiveDpi } from '../../../engines/measurement/index.js';

/**
 * Bridges serialisable project state to the pure layout engine and back.
 *
 * The engine only knows geometry; this module feeds it the paper, margins,
 * spacing, arrangement mode and per-group borders, then re-attaches the stored
 * editing parameters to each placement so preview and export read the same
 * objects. React components never call `computeLayout` with hand-built input.
 *
 * @module features/auto-layout/services/layoutService
 */

/** @returns {{widthMm:number,heightMm:number,orientation:string}} sheet size honouring orientation */
export function resolvePaper(paper) {
  const portrait = paper.orientation !== ORIENTATION.LANDSCAPE;
  const long = Math.max(paper.widthMm, paper.heightMm);
  const short = Math.min(paper.widthMm, paper.heightMm);
  return {
    widthMm: portrait ? short : long,
    heightMm: portrait ? long : short,
    orientation: paper.orientation ?? ORIENTATION.PORTRAIT,
  };
}

/**
 * @param {Project} project
 * @returns {Object} input for `computeLayout`
 */
export function toLayoutInput(project) {
  const page = resolvePaper(project.paper);

  return {
    page,
    margins: project.paper.marginsMm,
    spacing: project.paper.spacingMm,
    alignment: project.paper.alignment,
    arrangementMode: project.arrangementMode,
    groups: project.groups.map((group) => ({
      ...group,
      widthMm: group.widthMm,
      heightMm: group.heightMm,
      border: group.border ?? { mode: 'none', thicknessMm: 0 },
    })),
  };
}

function editsFor(project, assetId) {
  return project.edits?.[assetId] ?? null;
}

/**
 * Runs the layout and decorates placements with the parameters needed to draw
 * them (crop, adjustments, border, text) plus the resolution verdict.
 *
 * @param {Project} project
 * @returns {LayoutResult}
 */
export function computeProjectLayout(project) {
  const result = computeLayout(toLayoutInput(project));
  const groupsById = new Map(project.groups.map((group) => [group.id, group]));

  for (const placement of result.placements) {
    const group = groupsById.get(placement.groupId);
    const override = group?.overrides?.find((item) => item.slotIndex === placement.slotIndex);
    const assetId = override?.assetId ?? placement.assetId;
    const edits = editsFor(project, assetId);

    placement.assetId = assetId;
    placement.name = `${group?.name ?? 'Photo'} #${placement.slotIndex + 1}`;
    placement.crop = edits?.crop ?? null;
    placement.adjustments = edits?.adjustments ?? null;
    placement.texts = edits?.texts ?? [];
    placement.transparentBackground = edits?.transparentBackground !== false;
    placement.border = group?.border ?? edits?.border ?? { mode: 'none', thicknessMm: 0 };
    placement.effectiveDpi = effectiveDpi(
      project.assets?.[assetId]?.widthPx ?? 0,
      placement.widthMm,
    );
  }

  return result;
}

/**
 * Page summary for the status bar and the export dialog.
 * @param {LayoutResult} layout
 */
export function describeLayout(layout) {
  const perPage = layout.pages.map((page) => page.placements.length);
  const onePageArea = layout.area.widthMm * layout.area.heightMm;
  const freeAreaPerPageMm2 = layout.pages.map((page) =>
    Math.max(
      0,
      onePageArea -
        page.placements.reduce((used, p) => used + p.footprintWidthMm * p.footprintHeightMm, 0),
    ),
  );

  return {
    pageCount: layout.pageCount,
    placedCount: layout.placedCount,
    requestedCount: layout.requestedCount,
    perPage,
    columns: layout.columns,
    rows: layout.rowsPerColumn,
    // The tightest sheet page, because "how much room is left" only ever means
    // "on a sheet". Summing every page's photos against one page's area — the
    // obvious shortcut — reports a full A4 as nearly spent once it spans pages.
    freeAreaMm2: freeAreaPerPageMm2.length ? Math.min(...freeAreaPerPageMm2) : onePageArea,
    freeAreaPerPageMm2,
    errors: layout.issues.filter((issue) => issue.severity === 'error'),
    warnings: layout.issues.filter((issue) => issue.severity !== 'error'),
  };
}
