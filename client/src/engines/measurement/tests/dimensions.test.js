import { describe, expect, it } from 'vitest';
import { BORDER_MODE } from '@photoprint/shared';
import {
  alignAxis,
  aspectRatioLabel,
  boxOverflowsArea,
  boxesOverlap,
  fitBox,
  gridCapacity,
  photoFootprintMm,
  printableAreaMm,
} from '../dimensions.js';

describe('photo footprint vs border', () => {
  const photo = { widthMm: 35, heightMm: 45 };

  it('reserves no extra area for no border', () => {
    expect(photoFootprintMm(35, 45, { mode: BORDER_MODE.NONE, thicknessMm: 2 })).toEqual({
      widthMm: 35,
      heightMm: 45,
      outerInsetMm: 0,
    });
  });

  it('keeps an inside border within the declared photo size', () => {
    const footprint = photoFootprintMm(photo.widthMm, photo.heightMm, { mode: BORDER_MODE.INSIDE, thicknessMm: 2 });
    expect(footprint.widthMm).toBe(35);
    expect(footprint.outerInsetMm).toBe(0);
  });

  it('grows by half the thickness for a center-aligned border', () => {
    expect(photoFootprintMm(35, 45, { mode: BORDER_MODE.CENTER, thicknessMm: 2 })).toEqual({
      widthMm: 37,
      heightMm: 47,
      outerInsetMm: 1,
    });
  });

  it('grows by the full thickness on each side for an outside border', () => {
    expect(photoFootprintMm(35, 45, { mode: BORDER_MODE.OUTSIDE, thicknessMm: 2 })).toEqual({
      widthMm: 39,
      heightMm: 49,
      outerInsetMm: 2,
    });
  });

  it('ignores a negative thickness', () => {
    expect(photoFootprintMm(35, 45, { mode: BORDER_MODE.OUTSIDE, thicknessMm: -4 }).widthMm).toBe(35);
  });
});

describe('printable area and grid capacity', () => {
  it('subtracts margins exactly', () => {
    const area = printableAreaMm({
      widthMm: 210,
      heightMm: 297,
      marginsMm: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    expect(area).toEqual({ xMm: 10, yMm: 10, widthMm: 190, heightMm: 277 });
  });

  it('clamps a negative area to zero rather than returning nonsense', () => {
    const area = printableAreaMm({
      widthMm: 210,
      heightMm: 297,
      marginsMm: { top: 150, right: 120, bottom: 150, left: 120 },
    });
    expect(area.widthMm).toBe(0);
    expect(area.heightMm).toBe(0);
  });

  it('counts 5 columns x 5 rows of 35x45 on A4 with 10 mm margins and 2 mm gaps', () => {
    const grid = gridCapacity(190, 277, 35, 45, 2, 2);
    expect(grid.columns).toBe(5);
    expect(grid.rows).toBe(5);
    expect(grid.capacity).toBe(25);
    expect(grid.usedWidthMm).toBeCloseTo(5 * 35 + 4 * 2, 6);
  });

  it('never assumes a hardcoded 6x6 grid', () => {
    expect(gridCapacity(190, 277, 35, 45, 0, 0).capacity).toBe(5 * 6);
    expect(gridCapacity(277, 190, 35, 45, 2, 2).capacity).toBe(7 * 4);
  });

  it('returns zero when a single cell cannot fit', () => {
    expect(gridCapacity(20, 20, 35, 45, 2, 2).capacity).toBe(0);
  });
});

describe('placement helpers', () => {
  it('aligns within an area', () => {
    expect(alignAxis(10, 190, 100, 'left')).toBe(10);
    expect(alignAxis(10, 190, 100, 'center')).toBe(55);
    expect(alignAxis(10, 190, 100, 'right')).toBe(100);
  });

  it('covers and contains a frame', () => {
    const cover = fitBox(100, 50, 35, 45, 'cover');
    expect(cover.scale).toBe(45 / 50);
    expect(cover.width).toBeGreaterThan(35);

    const contain = fitBox(100, 50, 35, 45, 'contain');
    expect(contain.scale).toBe(35 / 100);
    expect(contain.height).toBeCloseTo(17.5, 6);
  });

  it('detects overlap but not edge contact', () => {
    const a = { xMm: 0, yMm: 0, widthMm: 10, heightMm: 10 };
    expect(boxesOverlap(a, { xMm: 10, yMm: 0, widthMm: 10, heightMm: 10 })).toBe(false);
    expect(boxesOverlap(a, { xMm: 9.99, yMm: 0, widthMm: 10, heightMm: 10 })).toBe(true);
    expect(boxesOverlap(a, { xMm: 1, yMm: 1, widthMm: 1, heightMm: 1 })).toBe(true);
  });

  it('detects overflow beyond an area', () => {
    const area = { xMm: 10, yMm: 10, widthMm: 100, heightMm: 100 };
    expect(boxOverflowsArea({ xMm: 10, yMm: 10, widthMm: 100, heightMm: 100 }, area)).toBe(false);
    expect(boxOverflowsArea({ xMm: 9, yMm: 10, widthMm: 100, heightMm: 100 }, area)).toBe(true);
    expect(boxOverflowsArea({ xMm: 10, yMm: 10, widthMm: 100.5, heightMm: 100 }, area)).toBe(true);
  });

  it('reduces passport 35x45 to 7:9', () => {
    expect(aspectRatioLabel(35, 45)).toBe('7:9');
    expect(aspectRatioLabel(50, 50)).toBe('1:1');
    expect(aspectRatioLabel(0, 45)).toBe('—');
  });
});
