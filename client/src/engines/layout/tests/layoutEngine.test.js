import { describe, expect, it } from 'vitest';
import { ARRANGEMENT_MODE, BORDER_MODE } from '@photoprint/shared';
import { boxesOverlap } from '../../measurement/dimensions.js';
import { computeLayout } from '../layoutEngine.js';

const A4 = { widthMm: 210, heightMm: 297 };

function makeGroup(overrides = {}) {
  return {
    id: 'g1',
    name: 'Person A',
    enabled: true,
    quantity: 8,
    widthMm: 35,
    heightMm: 45,
    assetIds: ['asset-1'],
    border: { mode: BORDER_MODE.NONE, thicknessMm: 0 },
    ...overrides,
  };
}

function layout(overrides = {}) {
  return computeLayout({
    page: A4,
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    spacing: { horizontal: 2, vertical: 2 },
    groups: [makeGroup()],
    arrangementMode: ARRANGEMENT_MODE.PERSON_WISE,
    ...overrides,
  });
}

/** The mandated invariant: nothing overlaps and nothing leaves the printable area. */
function expectValidSheet(result) {
  for (const page of result.pages) {
    for (let i = 0; i < page.placements.length; i += 1) {
      const a = page.placements[i];
      expect(a.footprintXMm).toBeGreaterThanOrEqual(result.area.xMm - 1e-6);
      expect(a.footprintYMm).toBeGreaterThanOrEqual(result.area.yMm - 1e-6);
      expect(a.footprintXMm + a.footprintWidthMm).toBeLessThanOrEqual(
        result.area.xMm + result.area.widthMm + 1e-6,
      );
      expect(a.footprintYMm + a.footprintHeightMm).toBeLessThanOrEqual(
        result.area.yMm + result.area.heightMm + 1e-6,
      );
      for (let j = i + 1; j < page.placements.length; j += 1) {
        expect(
          boxesOverlap(
            { xMm: a.footprintXMm, yMm: a.footprintYMm, widthMm: a.footprintWidthMm, heightMm: a.footprintHeightMm },
            {
              xMm: page.placements[j].footprintXMm,
              yMm: page.placements[j].footprintYMm,
              widthMm: page.placements[j].footprintWidthMm,
              heightMm: page.placements[j].footprintHeightMm,
            },
          ),
        ).toBe(false);
      }
    }
  }
}

describe('layout engine — basics', () => {
  it('places a single photo at the margin origin when alignment is start', () => {
    const result = layout({ groups: [makeGroup({ quantity: 1 })], alignment: { horizontal: 'left', vertical: 'top' } });
    expect(result.pageCount).toBe(1);
    expect(result.placements).toHaveLength(1);
    expect(result.placements[0].xMm).toBe(10);
    expect(result.placements[0].yMm).toBe(10);
    expect(result.placements[0].widthMm).toBe(35);
    expect(result.placements[0].heightMm).toBe(45);
    expectValidSheet(result);
  });

  it('places all requested copies of an identical group on one page', () => {
    const result = layout();
    expect(result.placedCount).toBe(8);
    expect(result.pageCount).toBe(1);
    expect(result.columns).toBe(5);
    expectValidSheet(result);
  });

  it('centres the used area horizontally when space optimisation is off', () => {
    const result = layout({ groups: [makeGroup({ quantity: 5 })], optimiseSpacing: false });
    const rowWidth = 5 * 35 + 4 * 2;
    expect(result.placements[0].footprintXMm).toBeCloseTo(10 + (190 - rowWidth) / 2, 6);
  });

  it('stretches a full-width row to the printable edge as space optimisation', () => {
    const result = layout({ groups: [makeGroup({ quantity: 5 })] });
    const left = Math.min(...result.placements.map((p) => p.footprintXMm));
    const right = Math.max(...result.placements.map((p) => p.footprintXMm + p.footprintWidthMm));
    expect(left).toBeCloseTo(10, 6);
    expect(right).toBeCloseTo(200, 6);
    expectValidSheet(result);
  });

  it('is deterministic: identical input produces byte-identical geometry', () => {
    const first = layout({ groups: [makeGroup({ quantity: 17 })] });
    const second = layout({ groups: [makeGroup({ quantity: 17 })] });
    expect(second.placements.map((p) => [p.xMm, p.yMm, p.pageIndex])).toEqual(
      first.placements.map((p) => [p.xMm, p.yMm, p.pageIndex]),
    );
  });
});

describe('layout engine — multiple people', () => {
  const threePeople = [
    makeGroup({ id: 'a', name: 'Person A', quantity: 8 }),
    makeGroup({ id: 'b', name: 'Person B', quantity: 12 }),
    makeGroup({ id: 'c', name: 'Person C', quantity: 6 }),
  ];

  it('keeps each person contiguous in person-wise order', () => {
    const result = layout({ groups: threePeople });
    const order = result.placements.map((p) => p.groupId);
    expect(order).toEqual([...Array(8).fill('a'), ...Array(12).fill('b'), ...Array(6).fill('c')]);
    expect(result.placedCount).toBe(26);
    expectValidSheet(result);
  });

  it('starts a new shelf for every group in row-wise mode', () => {
    const result = layout({
      groups: [makeGroup({ id: 'a', quantity: 3 }), makeGroup({ id: 'b', quantity: 3 }), makeGroup({ id: 'c', quantity: 3 })],
      arrangementMode: ARRANGEMENT_MODE.ROW_WISE,
    });
    const shelfPerGroup = new Map();
    for (const placement of result.placements) {
      shelfPerGroup.set(placement.groupId, Math.min(shelfPerGroup.get(placement.groupId) ?? Infinity, placement.footprintYMm));
    }
    expect(shelfPerGroup.get('a')).toBeLessThan(shelfPerGroup.get('b'));
    expect(shelfPerGroup.get('b')).toBeLessThan(shelfPerGroup.get('c'));
    expect(new Set(result.placements.map((p) => `${p.pageIndex}:${p.footprintYMm}`)).size).toBe(3);
    expectValidSheet(result);
  });

  it('lays each group downward in columns in column-wise mode', () => {
    const result = layout({ groups: threePeople, arrangementMode: ARRANGEMENT_MODE.COLUMN_WISE });
    const groupA = result.placements.filter((p) => p.groupId === 'a');
    const columnsOfA = [...new Set(groupA.map((p) => p.footprintXMm))].sort((a, b) => a - b);
    const capacityRows = Math.max(...groupA.map((p) => p.row)) + 1;

    expect(groupA).toHaveLength(8);
    expect(columnsOfA).toHaveLength(Math.ceil(8 / capacityRows));
    expect(capacityRows).toBeLessThanOrEqual(5);
    expectValidSheet(result);
  });

  it('respects manual group reordering', () => {
    const reordered = [threePeople[2], threePeople[0], threePeople[1]];
    const result = layout({ groups: reordered });
    expect(result.placements[0].groupId).toBe('c');
    expect(result.placements.at(-1).groupId).toBe('b');
  });

  it('skips a disabled group entirely', () => {
    const result = layout({ groups: [makeGroup({ id: 'a' }), makeGroup({ id: 'b', enabled: false, quantity: 30 })] });
    expect(result.placements.every((p) => p.groupId === 'a')).toBe(true);
    expect(result.requestedCount).toBe(8);
  });
});

describe('layout engine — mixed sizes, margins, spacing and borders', () => {
  it('handles different photo dimensions in the same sheet', () => {
    const result = layout({
      groups: [
        makeGroup({ id: 'a', quantity: 6, widthMm: 35, heightMm: 45 }),
        makeGroup({ id: 'b', quantity: 4, widthMm: 50, heightMm: 50 }),
        makeGroup({ id: 'c', quantity: 3, widthMm: 25, heightMm: 35 }),
      ],
    });
    expect(result.placedCount).toBe(13);
    expect(new Set(result.placements.map((p) => `${p.widthMm}x${p.heightMm}`)).size).toBe(3);
    expectValidSheet(result);
  });

  it('accounts for an outside border in the reserved footprint', () => {
    const border = { mode: BORDER_MODE.OUTSIDE, thicknessMm: 2 };
    const result = layout({ groups: [makeGroup({ quantity: 5, border })] });
    for (const placement of result.placements) {
      expect(placement.footprintWidthMm).toBe(39);
      expect(placement.widthMm).toBe(35);
      expect(placement.xMm - placement.footprintXMm).toBe(2);
    }
    expectValidSheet(result);
  });

  it('does not let an outside border push a photo off the sheet', () => {
    const result = layout({
      groups: [makeGroup({ quantity: 40, border: { mode: BORDER_MODE.OUTSIDE, thicknessMm: 3 } })],
      spacing: { horizontal: 0, vertical: 0 },
    });
    expectValidSheet(result);
  });

  it('shrinks the grid when margins grow', () => {
    const tight = layout({ margins: { top: 40, right: 40, bottom: 40, left: 40 } });
    const loose = layout({ margins: { top: 5, right: 5, bottom: 5, left: 5 } });
    expect(tight.capacityPerPage).toBeLessThan(loose.capacityPerPage);
    expectValidSheet(tight);
    expectValidSheet(loose);
  });

  it('reports an impossible sheet instead of placing nothing silently', () => {
    const result = layout({ margins: { top: 150, right: 120, bottom: 150, left: 120 } });
    expect(result.pageCount).toBe(0);
    expect(result.issues.some((issue) => issue.code === 'paper-no-area' && issue.severity === 'error')).toBe(true);
  });

  it('reports a photo larger than the printable area', () => {
    const result = layout({ groups: [makeGroup({ quantity: 4, widthMm: 260, heightMm: 320 })] });
    expect(result.placements).toHaveLength(0);
    expect(result.issues.some((issue) => issue.code === 'photo-too-large')).toBe(true);
  });
});

describe('layout engine — landscape and multipage', () => {
  it('swaps the sheet for landscape and gains columns', () => {
    const portrait = layout({ groups: [makeGroup({ quantity: 40 })] });
    const landscape = layout({
      page: { widthMm: 210, heightMm: 297, orientation: 'landscape' },
      groups: [makeGroup({ quantity: 40 })],
    });
    expect(landscape.page.widthMm).toBe(297);
    expect(landscape.page.heightMm).toBe(210);
    expect(landscape.columns).toBeGreaterThan(portrait.columns);
    expect(landscape.capacityPerPage).toBeGreaterThan(portrait.capacityPerPage);
    expectValidSheet(landscape);
  });

  it('flows onto additional pages instead of clipping', () => {
    const result = layout({ groups: [makeGroup({ quantity: 60 })] });
    expect(result.pageCount).toBeGreaterThan(1);
    expect(result.placedCount).toBe(60);
    expect(result.pages.every((page) => page.placements.length > 0)).toBe(true);
    expect(result.issues.some((issue) => issue.code === 'multipage')).toBe(true);
    expectValidSheet(result);
  });

  it('splits a group across pages at the block capacity', () => {
    const single = layout({ groups: [makeGroup({ quantity: 25 })] });
    const doubled = layout({ groups: [makeGroup({ quantity: 26 })] });
    expect(single.pageCount).toBe(1);
    expect(doubled.pageCount).toBe(2);
    expect(doubled.pages[1].placements).toHaveLength(1);
    expectValidSheet(doubled);
  });

  it('handles an A3 sheet with two large groups', () => {
    const result = layout({
      page: { widthMm: 297, heightMm: 420 },
      groups: [
        makeGroup({ id: 'a', quantity: 24 }),
        makeGroup({ id: 'b', quantity: 30, widthMm: 51, heightMm: 51 }),
      ],
    });
    expect(result.placedCount).toBe(54);
    expectValidSheet(result);
  });

  it('stops at the page limit and warns about the remainder', () => {
    const result = layout({ groups: [makeGroup({ quantity: 400 })], maxPages: 3 });
    expect(result.pages.length).toBeLessThanOrEqual(3);
    expect(result.issues.some((issue) => issue.code === 'page-limit')).toBe(true);
  });
});

describe('layout engine — manual placement', () => {
  it('honours a locked position and flags the collision it creates', () => {
    const result = layout({
      groups: [
        makeGroup({
          quantity: 3,
          overrides: [{ slotIndex: 0, xMm: 120, yMm: 200, lockedPosition: true }],
        }),
      ],
      alignment: { horizontal: 'left', vertical: 'top' },
    });
    const moved = result.placements.find((p) => p.slotIndex === 0);
    expect(moved.xMm).toBe(120);
    expect(moved.yMm).toBe(200);
    expect(moved.manual).toBe(true);
    expectValidSheet(result);
  });
});
