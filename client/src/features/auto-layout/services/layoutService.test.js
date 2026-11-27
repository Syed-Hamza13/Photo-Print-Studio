import { describe, expect, it } from 'vitest';
import { ARRANGEMENT_MODE, ORIENTATION } from '@photoprint/shared';
import { computeProjectLayout, describeLayout, resolvePaper } from './layoutService.js';

const A4 = { widthMm: 210, heightMm: 297 };
const MARGINS = { top: 10, right: 10, bottom: 10, left: 10 };
const SPACING = { horizontal: 2, vertical: 2 };
/** One 35 x 45 mm photo without a border. */
const PHOTOS = (quantity) => ({
  id: 'g1',
  name: 'Person A',
  enabled: true,
  quantity,
  widthMm: 35,
  heightMm: 45,
  assetIds: ['a1'],
  overrides: [],
});

function project(overrides = {}) {
  return {
    paper: { ...A4, orientation: ORIENTATION.PORTRAIT, marginsMm: MARGINS, spacingMm: SPACING },
    groups: [PHOTOS(8)],
    edits: { a1: { crop: null, adjustments: null, texts: [], border: { mode: 'none', thicknessMm: 0 } } },
    assets: { a1: { widthPx: 1200, heightPx: 1600 } },
    arrangementMode: ARRANGEMENT_MODE.PERSON_WISE,
    dpi: 300,
    ...overrides,
  };
}

describe('resolvePaper', () => {
  it('keeps a portrait sheet as authored', () => {
    expect(resolvePaper({ ...A4, orientation: ORIENTATION.PORTRAIT })).toMatchObject({
      widthMm: 210,
      heightMm: 297,
    });
  });

  it('swaps the edges for landscape instead of rotating values', () => {
    expect(resolvePaper({ ...A4, orientation: ORIENTATION.LANDSCAPE })).toMatchObject({
      widthMm: 297,
      heightMm: 210,
    });
  });
});

describe('computeProjectLayout', () => {
  it('decorates each placement with the editing parameters the renderer needs', () => {
    const layout = computeProjectLayout(project());

    expect(layout.placements).toHaveLength(8);
    for (const placement of layout.placements) {
      expect(placement.assetId).toBe('a1');
      expect(placement.border).toEqual({ mode: 'none', thicknessMm: 0 });
      expect(placement.texts).toEqual([]);
      // 1200 px printed across 35 mm.
      expect(placement.effectiveDpi).toBeCloseTo(870.857, 2);
    }
    expect(layout.placements[0].name).toBe('Person A #1');
  });

  it('honours a per-slot asset override', () => {
    const withOverride = project({
      groups: [
        {
          ...PHOTOS(2),
          overrides: [{ slotIndex: 1, assetId: 'a2' }],
        },
      ],
      assets: {
        a1: { widthPx: 1200, heightPx: 1600 },
        a2: { widthPx: 600, heightPx: 800 },
      },
    });

    const layout = computeProjectLayout(withOverride);

    expect(layout.placements.map((p) => p.assetId)).toEqual(['a1', 'a2']);
    expect(layout.placements[1].effectiveDpi).toBeCloseTo(435.429, 2);
  });
});

describe('describeLayout', () => {
  it('reports the space left on a single sheet', () => {
    const summary = describeLayout(computeProjectLayout(project()));

    // 190 x 277 mm printable minus 8 photos of 35 x 45 mm.
    expect(summary.freeAreaMm2).toBeCloseTo(190 * 277 - 8 * 35 * 45, 6);
    expect(summary.placedCount).toBe(8);
    expect(summary.pageCount).toBe(1);
  });

  it('never lets one sheet report less than zero free area', () => {
    const summary = describeLayout(computeProjectLayout(project({ groups: [PHOTOS(120)] })));

    expect(summary.pageCount).toBeGreaterThan(1);
    expect(summary.freeAreaMm2).toBeGreaterThanOrEqual(0);
  });

  /**
   * Regression: the shortcut of subtracting every page's photos from one page's
   * area made a 30-copy sheet look 90% spent while each individual sheet still
   * had a third of it free.
   */
  it('measures free area per sheet page and reports the tightest', () => {
    const layout = computeProjectLayout(project({ groups: [PHOTOS(30)] }));
    const summary = describeLayout(layout);
    const printable = 190 * 277;
    const photo = 35 * 45;

    expect(summary.pageCount).toBe(2);
    expect(summary.perPage).toEqual([25, 5]);
    expect(summary.freeAreaPerPageMm2).toHaveLength(2);
    expect(summary.freeAreaPerPageMm2[0]).toBeCloseTo(printable - 25 * photo, 6);
    expect(summary.freeAreaPerPageMm2[1]).toBeCloseTo(printable - 5 * photo, 6);
    expect(summary.freeAreaMm2).toBeCloseTo(printable - 25 * photo, 6);
  });
});
