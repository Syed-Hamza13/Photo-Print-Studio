import { describe, expect, it } from 'vitest';
import { BASE_PIXELS_PER_MM, clampZoom, zoomToFitSheet } from './useEditorStore.js';
import { ZOOM_LIMITS } from '../config/editorConfig.js';

/**
 * The fit calculation is the one place a screen measurement and a millimetre
 * measurement meet, and `zoom` is a multiplier of `BASE_PIXELS_PER_MM` — never a
 * pixel-per-millimetre value itself. Getting that wrong draws the sheet four times
 * too large, which is exactly what this file used to do.
 */

const A4 = { widthMm: 210, heightMm: 297 };

describe('zoomToFitSheet', () => {
  it('returns a zoom multiplier, not a pixel-per-millimetre scale', () => {
    const zoom = zoomToFitSheet(A4.widthMm, A4.heightMm, 1126, 666);

    // 666 px of height across 297 mm is 2.24 px/mm. As a multiplier of the 4 px/mm
    // base that is 0.56, and the 0.95 breathing room makes it ~0.53.
    expect(zoom).toBeCloseTo(0.53, 2);
    expect(zoom).toBeLessThan(1);
  });

  it('leaves the whole sheet inside the available box', () => {
    for (const box of [
      { x: 1126, y: 666 },
      { x: 640, y: 420 },
      { x: 2600, y: 1500 },
      { x: 160, y: 120 },
    ]) {
      const zoom = zoomToFitSheet(A4.widthMm, A4.heightMm, box.x, box.y);
      const widthPx = A4.widthMm * BASE_PIXELS_PER_MM * zoom;
      const heightPx = A4.heightMm * BASE_PIXELS_PER_MM * zoom;

      // The clamp floor can only make the sheet smaller than the box, never larger,
      // except on a box so small that even the minimum zoom overflows.
      if (zoom > ZOOM_LIMITS.min) {
        expect(widthPx).toBeLessThanOrEqual(box.x + 0.5);
        expect(heightPx).toBeLessThanOrEqual(box.y + 0.5);
      }
    }
  });

  it('is limited by whichever edge runs out first', () => {
    const tall = zoomToFitSheet(A4.widthMm, A4.heightMm, 4000, 500);
    const wide = zoomToFitSheet(A4.widthMm, A4.heightMm, 500, 4000);

    expect(tall).toBeLessThan(wide);
  });

  it('never returns a zoom outside the toolbar range', () => {
    expect(zoomToFitSheet(A4.widthMm, A4.heightMm, 20000, 20000)).toBeLessThanOrEqual(ZOOM_LIMITS.max);
    expect(zoomToFitSheet(A4.widthMm, A4.heightMm, 4, 4)).toBeGreaterThanOrEqual(ZOOM_LIMITS.min);
  });

  it('falls back to 1 instead of dividing by a zero or missing measurement', () => {
    expect(zoomToFitSheet(0, 0, 1000, 1000)).toBe(1);
    expect(zoomToFitSheet(A4.widthMm, A4.heightMm, 0, 0)).toBe(1);
  });
});

describe('clampZoom', () => {
  it('keeps the keyboard, wheel and fit paths on the same range', () => {
    expect(clampZoom(0.001)).toBe(ZOOM_LIMITS.min);
    expect(clampZoom(99)).toBe(ZOOM_LIMITS.max);
    expect(clampZoom(1)).toBe(1);
  });
});
