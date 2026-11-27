import { ARRANGEMENT_MODE, DEFAULT_ALIGNMENT } from '@photoprint/shared';
import { gridCapacity, alignAxis, printableAreaMm, boxesOverlap, photoFootprintMm } from '../measurement/index.js';
import { blockShape, buildLayoutGroups } from './slots.js';
import { packBlocks, planRowFill } from './pack.js';

/**
 * Deterministic print-sheet layout engine.
 *
 * Pure module: no React, no Zustand, no Fabric.js, no DOM. It takes a structured
 * description of the sheet and the photo groups and returns final physical
 * positions in millimetres, so the same input always produces the same sheet and
 * the result can be asserted in unit tests.
 *
 * @module engines/layout/layoutEngine
 */

/** @returns {number} mm, accepting the `{width, unit}` shorthand from the spec */
function resolveMm(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function normaliseInput(input) {
  const page = input.page ?? {};
  const orientation = page.orientation ?? 'portrait';
  let widthMm = resolveMm(page.widthMm ?? page.width, page.widthMm);
  let heightMm = resolveMm(page.heightMm ?? page.height, page.heightMm);

  if (orientation === 'landscape' && widthMm < heightMm) [widthMm, heightMm] = [heightMm, widthMm];
  if (orientation === 'portrait' && widthMm > heightMm) [widthMm, heightMm] = [heightMm, widthMm];

  const margins = { top: 0, right: 0, bottom: 0, left: 0, ...(input.margins ?? {}) };
  const spacing = { horizontal: 0, vertical: 0, ...(input.spacing ?? {}) };

  return {
    page: { widthMm, heightMm, orientation },
    margins,
    spacing,
    groups: input.groups ?? [],
    arrangementMode: input.arrangementMode ?? ARRANGEMENT_MODE.PERSON_WISE,
    alignment: { ...DEFAULT_ALIGNMENT, ...(input.alignment ?? {}) },
    maxPages: input.maxPages ?? 50,
    optimiseSpacing: input.optimiseSpacing !== false,
  };
}

/**
 * Splits one group's slot stream into page-sized blocks.
 * @param {LayoutGroup} group
 * @param {{columns:number,rows:number}} capacity
 * @param {ArrangementMode} mode
 * @param {{horizontal:number,vertical:number}} spacing
 * @returns {Object[]}
 */
function buildBlocks(group, capacity, mode, spacing) {
  const { perBlock } = blockShape(group, capacity, mode);
  const blocks = [];

  for (let start = 0; start < group.slots.length; start += perBlock) {
    const chunk = group.slots.slice(start, start + perBlock);
    const columns =
      mode === ARRANGEMENT_MODE.COLUMN_WISE ? 1 : Math.min(chunk.length, Math.max(1, capacity.columns));
    const rows = mode === ARRANGEMENT_MODE.ROW_WISE ? 1 : Math.ceil(chunk.length / Math.max(1, columns));

    blocks.push({
      id: `${group.id}:${start}`,
      groupId: group.id,
      groupName: group.name,
      cellWidthMm: group.footprintWidthMm,
      cellHeightMm: group.footprintHeightMm,
      photoWidthMm: group.widthMm,
      photoHeightMm: group.heightMm,
      outerInsetMm: group.outerInsetMm,
      border: group.border,
      columns,
      rows,
      widthMm: columns * group.footprintWidthMm + Math.max(0, columns - 1) * spacing.horizontal,
      heightMm: rows * group.footprintHeightMm + Math.max(0, rows - 1) * spacing.vertical,
      cells: chunk.map((slot, index) => ({ slot, col: index % columns, row: Math.floor(index / columns) })),
    });
  }
  return blocks;
}

/**
 * Shifts every placement on a page so the used area sits according to the
 * configured horizontal/vertical alignment.
 */
function applyAlignment(pages, area, alignment) {
  for (const page of pages) {
    if (page.placements.length === 0) continue;
    const minX = Math.min(...page.placements.map((p) => p.footprintXMm));
    const maxX = Math.max(...page.placements.map((p) => p.footprintXMm + p.footprintWidthMm));
    const minY = Math.min(...page.placements.map((p) => p.footprintYMm));
    const maxY = Math.max(...page.placements.map((p) => p.footprintYMm + p.footprintHeightMm));

    const offsetX = alignAxis(area.xMm, area.widthMm, maxX - minX, alignment.horizontal) - minX;
    const offsetY = alignAxis(area.yMm, area.heightMm, maxY - minY, alignment.vertical) - minY;

    for (const placement of page.placements) {
      placement.footprintXMm += offsetX;
      placement.footprintYMm += offsetY;
      placement.xMm += offsetX;
      placement.yMm += offsetY;
    }
  }
}

/** Applies user-pinned positions and reports collisions they create. */
function applyOverrides(placements, groups) {
  const overridesByGroup = new Map(groups.map((group) => [group.id, group.overrides ?? []]));

  for (const placement of placements) {
    const override = overridesByGroup.get(placement.groupId)?.find((item) => item.slotIndex === placement.slotIndex);
    if (!override || !Number.isFinite(override.xMm) || !Number.isFinite(override.yMm)) continue;

    const footprint = placement.footprintWidthMm - placement.widthMm;
    const inset = footprint / 2;
    placement.manual = true;
    placement.xMm = override.xMm;
    placement.yMm = override.yMm;
    placement.footprintXMm = override.xMm - inset;
    placement.footprintYMm = override.yMm - inset;
    if (Number.isFinite(override.pageIndex)) placement.pageIndex = override.pageIndex;
    placement.lockedPosition = override.lockedPosition !== false;
    placement.lockedSize = override.lockedSize === true;
    if (Number.isFinite(override.widthMm) && Number.isFinite(override.heightMm)) {
      placement.widthMm = override.widthMm;
      placement.heightMm = override.heightMm;
      placement.footprintWidthMm = override.widthMm + inset * 2;
      placement.footprintHeightMm = override.heightMm + inset * 2;
    }
  }

  const issues = [];
  for (let i = 0; i < placements.length; i += 1) {
    for (let j = i + 1; j < placements.length; j += 1) {
      const a = placements[i];
      const b = placements[j];
      if (a.pageIndex !== b.pageIndex) continue;
      if (!a.manual && !b.manual) continue;
      if (boxesOverlap(toBox(a), toBox(b))) {
        issues.push({
          severity: 'warning',
          code: 'manual-overlap',
          groupId: b.manual ? b.groupId : a.groupId,
          message: `Manual placement of ${b.manual ? b.name : a.name} overlaps another photo.`,
        });
      }
    }
  }
  return issues;
}

function toBox(placement) {
  return {
    xMm: placement.footprintXMm,
    yMm: placement.footprintYMm,
    widthMm: placement.footprintWidthMm,
    heightMm: placement.footprintHeightMm,
  };
}

/**
 * Runs the layout.
 *
 * @param {Object} input see the module example in docs/ARCHITECTURE.md
 * @returns {LayoutResult}
 */
export function computeLayout(input) {
  const config = normaliseInput(input);
  const area = printableAreaMm({
    widthMm: config.page.widthMm,
    heightMm: config.page.heightMm,
    marginsMm: config.margins,
  });

  const issues = [];
  const pages = [];
  const placements = [];

  if (area.widthMm <= 0 || area.heightMm <= 0) {
    return {
      pages: [],
      placements: [],
      pageCount: 0,
      placedCount: 0,
      requestedCount: 0,
      columns: 0,
      rowsPerColumn: 0,
      capacityPerPage: 0,
      area,
      page: config.page,
      issues: [
        {
          severity: 'error',
          code: 'paper-no-area',
          message: 'Margins leave no printable area. Reduce the margins or choose a larger sheet.',
        },
      ],
    };
  }

  const groups = buildLayoutGroups(config.groups);
  const requestedCount = groups.reduce((total, group) => total + group.quantity, 0);

  const blocks = [];
  for (const group of groups) {
    const capacity = gridCapacity(
      area.widthMm,
      area.heightMm,
      group.footprintWidthMm,
      group.footprintHeightMm,
      config.spacing.horizontal,
      config.spacing.vertical,
    );

    if (capacity.columns === 0 || capacity.rows === 0) {
      issues.push({
        severity: 'error',
        code: 'photo-too-large',
        groupId: group.id,
        message: `"${group.name}" at ${group.widthMm} x ${group.heightMm} mm${
          group.outerInsetMm > 0 ? ` plus border` : ''
        } does not fit the printable area.`,
      });
      continue;
    }

    blocks.push(...buildBlocks(group, capacity, config.arrangementMode, config.spacing));
  }

  const shareShelves = config.arrangementMode !== ARRANGEMENT_MODE.ROW_WISE;
  const { placed, unplaced } = packBlocks(blocks, area, config.spacing, {
    shareShelves,
    maxPages: config.maxPages,
  });

  const rowFill = config.optimiseSpacing ? planRowFill(placed, area, config.spacing.horizontal) : new Map();

  for (const entry of placed) {
    const { block } = entry;
    const extraGap = rowFill.get(block.id) ?? 0;
    const gapX = config.spacing.horizontal + extraGap;
    const xOffset = entry.xMm;

    if (!pages[entry.pageIndex]) {
      pages[entry.pageIndex] = { index: entry.pageIndex, widthMm: config.page.widthMm, heightMm: config.page.heightMm, placements: [] };
    }

    for (const cell of block.cells) {
      const footprintXMm = xOffset + cell.col * (block.cellWidthMm + gapX);
      const footprintYMm = entry.yMm + cell.row * (block.cellHeightMm + config.spacing.vertical);
      const placement = {
        key: `${block.groupId}:${cell.slot.slotIndex}:${entry.pageIndex}`,
        name: `${block.groupName} #${cell.slot.slotIndex + 1}`,
        groupId: block.groupId,
        groupName: block.groupName,
        assetId: cell.slot.assetId,
        slotIndex: cell.slot.slotIndex,
        pageIndex: entry.pageIndex,
        xMm: footprintXMm + block.outerInsetMm,
        yMm: footprintYMm + block.outerInsetMm,
        widthMm: block.photoWidthMm,
        heightMm: block.photoHeightMm,
        footprintXMm,
        footprintYMm,
        footprintWidthMm: block.cellWidthMm,
        footprintHeightMm: block.cellHeightMm,
        outerInsetMm: block.outerInsetMm,
        border: block.border,
        row: cell.row,
        column: cell.col,
        manual: false,
        lockedPosition: false,
        lockedSize: false,
      };
      placements.push(placement);
      pages[entry.pageIndex].placements.push(placement);
    }
  }

  applyAlignment(pages, area, config.alignment);
  issues.push(...applyOverrides(placements, groups));

  for (const block of unplaced) {
    issues.push({
      severity: 'warning',
      code: 'page-limit',
      groupId: block.groupId,
      message: `${block.cells.length} copy of ${block.groupName} could not be placed within the page limit.`,
    });
  }

  if (pages.length > 1) {
    issues.push({
      severity: 'warning',
      code: 'multipage',
      message: `Photos need ${pages.length} pages at these settings.`,
    });
  }

  const firstBlock = placed[0]?.block;

  return {
    pages,
    placements,
    pageCount: pages.length,
    placedCount: placements.length,
    requestedCount,
    columns: firstBlock?.columns ?? 0,
    rowsPerColumn: firstBlock?.rows ?? 0,
    capacityPerPage: firstBlock ? firstBlock.columns * firstBlock.rows : 0,
    area,
    page: config.page,
    issues: issues.filter(Boolean),
  };
}

export { photoFootprintMm };
