import { ARRANGEMENT_MODE } from '@photoprint/shared';
import { photoFootprintMm } from '../measurement/dimensions.js';

/**
 * Expands photo groups into an ordered stream of printable slots and turns each
 * group into a rectangular block sized for the sheet it must live on.
 *
 * Ordering is deterministic: group order is the user's manual order, and within a
 * group slots run in ascending slot index. Asset assignment cycles through the
 * group's assets so a person with three uploads and 12 copies gets 4 of each.
 *
 * @module engines/layout/slots
 */

/**
 * @param {PhotoGroup} group
 * @param {number} index fallback ordinal used for stable ordering
 * @returns {LayoutGroup}
 */
function normaliseGroup(group, index) {
  const border = group.border ?? { mode: 'none', thicknessMm: 0 };
  const footprint = photoFootprintMm(group.widthMm, group.heightMm, border);
  const assetIds = group.assetIds?.length ? group.assetIds : [null];

  return {
    id: group.id ?? `group-${index}`,
    name: group.name ?? `Group ${index + 1}`,
    order: index,
    quantity: Math.max(0, Math.floor(group.quantity ?? 0)),
    widthMm: group.widthMm,
    heightMm: group.heightMm,
    border,
    assetIds,
    overrides: group.overrides ?? [],
    footprintWidthMm: footprint.widthMm,
    footprintHeightMm: footprint.heightMm,
    outerInsetMm: footprint.outerInsetMm,
    enabled: group.enabled !== false,
  };
}

/**
 * @param {PhotoGroup[]} groups
 * @returns {LayoutGroup[]} enabled groups, in user order, with slots attached
 */
export function buildLayoutGroups(groups = []) {
  return groups
    .map(normaliseGroup)
    .filter((group) => group.enabled && group.quantity > 0 && group.widthMm > 0 && group.heightMm > 0)
    .map((group) => ({
      ...group,
      slots: Array.from({ length: group.quantity }, (_, slotIndex) => ({
        slotIndex,
        groupId: group.id,
        assetId: group.assetIds[slotIndex % group.assetIds.length],
      })),
    }));
}

/**
 * A block is one group's run of consecutive photo cells on one page.
 * @typedef {Object} LayoutBlock
 * @property {string} groupId
 * @property {string} groupName
 * @property {number} cellWidthMm
 * @property {number} cellHeightMm
 * @property {number} columns
 * @property {Array<{slot:Object,col:number,row:number}>} cells
 * @property {number} widthMm
 * @property {number} heightMm
 * @property {Object[]} overrides
 */

/**
 * Columns/rows for a group's block under the active arrangement mode, plus the
 * number of slots one block may hold before the run must continue elsewhere.
 *
 * - person: fill the sheet width first, then wrap down (reading order)
 * - row: one row per block, so each group visibly starts a new line
 * - column: one column per block, so each group advances rightward
 *
 * @param {LayoutGroup} group
 * @param {{columns:number,rows:number}} capacity
 * @param {ArrangementMode} mode
 * @returns {{columns:number,rows:number,perBlock:number}}
 */
export function blockShape(group, capacity, mode) {
  const items = group.slots.length;

  if (mode === ARRANGEMENT_MODE.ROW_WISE) {
    return { columns: Math.min(items, Math.max(1, capacity.columns)), rows: 1, perBlock: Math.max(1, capacity.columns) };
  }
  if (mode === ARRANGEMENT_MODE.COLUMN_WISE) {
    return { columns: 1, rows: Math.min(items, Math.max(1, capacity.rows)), perBlock: Math.max(1, capacity.rows) };
  }
  const columns = Math.min(items, Math.max(1, capacity.columns));
  return { columns, rows: Math.ceil(items / columns), perBlock: columns * Math.max(1, capacity.rows) };
}
