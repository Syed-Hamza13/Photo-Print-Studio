import { describe, expect, it } from 'vitest';
import { rasterCacheKey, rotatedBounds } from './pipeline.js';

const CROP_ALL = { x: 0, y: 0, width: 1, height: 1 };

describe('rasterCacheKey', () => {
  it('keys a print-sized request by its physical size', () => {
    const small = rasterCacheKey({ assetId: 'a', widthMm: 35, heightMm: 45, dpi: 300, crop: CROP_ALL });
    const large = rasterCacheKey({ assetId: 'a', widthMm: 50, heightMm: 50, dpi: 300, crop: CROP_ALL });

    expect(small).not.toBe(large);
    expect(small).toContain('35.0000');
  });

  /**
   * Regression: the crop stage sizes its raster in pixels and supplies no
   * millimetres at all. Reading `.toFixed` off undefined threw inside the cache
   * key, so the whole request rejected and the stage never showed the photo.
   */
  it('accepts a pixel-sized request that has no millimetres', () => {
    const stage = { assetId: 'a', widthPx: 900, heightPx: 446, crop: CROP_ALL, forceFormat: 'jpeg' };

    expect(() => rasterCacheKey(stage)).not.toThrow();
    expect(rasterCacheKey(stage)).toContain('/px/px/');
  });

  it('separates two pixel-sized requests by their pixels', () => {
    const wide = rasterCacheKey({ assetId: 'a', widthPx: 900, heightPx: 446, crop: CROP_ALL });
    const narrow = rasterCacheKey({ assetId: 'a', widthPx: 600, heightPx: 446, crop: CROP_ALL });

    expect(wide).not.toBe(narrow);
  });

  it('separates two crop rectangles of the same photo and size', () => {
    const left = rasterCacheKey({ assetId: 'a', widthMm: 35, heightMm: 45, dpi: 300, crop: { ...CROP_ALL, x: 0 } });
    const right = rasterCacheKey({ assetId: 'a', widthMm: 35, heightMm: 45, dpi: 300, crop: { ...CROP_ALL, x: 0.4 } });

    expect(left).not.toBe(right);
  });
});

describe('rotatedBounds', () => {
  it('swaps the edges at a quarter turn', () => {
    expect(rotatedBounds(1600, 793, 90)).toEqual({ width: 793, height: 1600 });
  });

  it('keeps the box at no rotation', () => {
    expect(rotatedBounds(1600, 793, 0)).toEqual({ width: 1600, height: 793 });
  });
});
