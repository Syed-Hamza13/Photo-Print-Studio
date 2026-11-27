/**
 * Shelf packer for layout blocks.
 *
 * Blocks never overlap by construction: a pen walks left to right across the
 * printable area, drops to a new shelf when the current one is full, and starts a
 * new page when the sheet is full. If a block cannot fit even on an empty sheet it
 * is reported as unplaceable rather than silently clipped.
 *
 * @module engines/layout/pack
 */

/** Geometry comparisons use a tiny tolerance so float noise cannot shift a row. */
const EPS = 1e-6;

/**
 * @typedef {Object} PackedBlock
 * @property {Object} block
 * @property {number} pageIndex
 * @property {number} xMm
 * @property {number} yMm
 * @property {number} shelfKey identifies blocks that share a horizontal band
 */

/**
 * @param {Object[]} blocks
 * @param {{xMm:number,yMm:number,widthMm:number,heightMm:number}} area
 * @param {{horizontal:number,vertical:number}} spacing
 * @param {{shareShelves?:boolean, maxPages?:number}} [options]
 * @returns {{placed:PackedBlock[], unplaced:Object[], pageCount:number}}
 */
export function packBlocks(blocks, area, spacing, options = {}) {
  const shareShelves = options.shareShelves !== false;
  const right = area.xMm + area.widthMm;
  const bottom = area.yMm + area.heightMm;

  const placed = [];
  const unplaced = [];

  let pageIndex = 0;
  let cursorX = area.xMm;
  let cursorY = area.yMm;
  let shelfHeight = 0;
  let shelfCounter = 0;

  const fits = (x, y, block) => x + block.widthMm <= right + EPS && y + block.heightMm <= bottom + EPS;
  const startShelf = () => {
    cursorX = area.xMm;
    cursorY += shelfHeight + spacing.vertical;
    shelfHeight = 0;
    shelfCounter += 1;
  };
  const startPage = () => {
    pageIndex += 1;
    cursorX = area.xMm;
    cursorY = area.yMm;
    shelfHeight = 0;
    shelfCounter += 1;
  };

  for (const block of blocks) {
    if (cursorX > area.xMm + EPS && (!shareShelves || cursorX + block.widthMm > right + EPS)) {
      startShelf();
    }

    if (!fits(cursorX, cursorY, block)) {
      if (cursorX > area.xMm + EPS) {
        startShelf();
      }
      if (!fits(cursorX, cursorY, block)) {
        if (!fits(area.xMm, area.yMm, block)) {
          unplaced.push(block);
          continue;
        }
        startPage();
      }
    }

    if (options.maxPages && pageIndex >= options.maxPages) {
      unplaced.push(block);
      continue;
    }

    placed.push({ block, pageIndex, xMm: cursorX, yMm: cursorY, shelfKey: `${pageIndex}:${shelfCounter}` });
    cursorX += block.widthMm + spacing.horizontal;
    shelfHeight = Math.max(shelfHeight, block.heightMm);
  }

  return { placed, unplaced, pageCount: placed.length ? pageIndex + 1 : 1 };
}

/**
 * Widens the horizontal gap inside a block that has a shelf to itself so the row
 * spans the printable width exactly. This is the "automatic space optimization"
 * pass: it only touches shelves where stretching cannot collide with a neighbour,
 * and the caller re-validates overflow afterwards.
 *
 * @param {PackedBlock[]} packed
 * @param {{xMm:number,widthMm:number}} area
 * @param {number} spacingHorizontalMm
 * @param {number} maxExtraMm cap so a sparse row does not stretch absurdly
 * @returns {Map<string,number>} blockId -> extra gap per cell
 */
export function planRowFill(packed, area, spacingHorizontalMm, maxExtraMm = 12) {
  const shelfGroups = new Map();
  for (const entry of packed) {
    const list = shelfGroups.get(entry.shelfKey) ?? [];
    list.push(entry);
    shelfGroups.set(entry.shelfKey, list);
  }

  const extras = new Map();
  for (const entries of shelfGroups.values()) {
    if (entries.length !== 1) continue;
    const { block, xMm } = entries[0];
    if (block.columns < 2) continue;
    const isFull = block.cells.length === block.columns * block.rows;
    if (!isFull) continue;

    const available = area.xMm + area.widthMm - xMm;
    const cellTotal = block.columns * block.cellWidthMm;
    const gaps = block.columns - 1;
    const targetGap = Math.min(spacingHorizontalMm + maxExtraMm, (available - cellTotal) / gaps);
    if (targetGap > spacingHorizontalMm + EPS) {
      extras.set(block.id, targetGap - spacingHorizontalMm);
    }
  }
  return extras;
}
