import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./assetRegistry.js', () => ({
  getAssetBitmap: vi.fn(async () => ({ width: 1200, height: 1600 })),
  getAssetBlob: vi.fn(() => new Blob(['source'])),
}));

vi.mock('../../workers/imageWorkerClient.js', () => ({
  // A worker that is unavailable makes the service render on the calling thread,
  // which is the path these assertions are about.
  requestRaster: vi.fn(async () => null),
  releaseRaster: vi.fn(),
}));

vi.mock('./canvas.js', () => ({
  canvasToBlob: vi.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer })),
}));

vi.mock('./pipeline.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    renderPhoto: vi.fn(() => ({ canvas: {}, widthPx: 413, heightPx: 531, upscale: 1 })),
  };
});

const { renderPhoto } = await import('./pipeline.js');
const { clearRasterCache, rasterCacheSize, renderRaster } = await import('./rasterService.js');

const request = (overrides = {}) => ({
  assetId: 'asset-1',
  widthMm: 35,
  heightMm: 45,
  dpi: 300,
  ...overrides,
});

beforeEach(() => {
  clearRasterCache();
  renderPhoto.mockClear();
});

describe('renderRaster', () => {
  /**
   * Regression: eight copies of one photo mount eight `<img>` elements that all ask
   * for the same raster. Each used to start its own render and each result carried its
   * own object URL, so the cache revoked URLs the first seven images were displaying.
   */
  it('shares one render between identical concurrent requests', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => renderRaster(request())));

    expect(renderPhoto).toHaveBeenCalledTimes(1);
    expect(new Set(results.map((raster) => raster.blob))).toHaveLength(1);
    for (const raster of results) expect(raster).toBe(results[0]);
  });

  it('hands out bytes, not object URLs, so no consumer can revoke another', async () => {
    const raster = await renderRaster(request());

    expect(raster).not.toHaveProperty('url');
    expect(raster.blob).toBeTruthy();
    expect(raster.bytes).toBeInstanceOf(Uint8Array);
    expect(raster.widthPx).toBe(413);
    expect(raster.upscale).toBe(1);
  });

  it('caches by geometry and re-renders when the print size changes', async () => {
    const first = await renderRaster(request());
    const cached = await renderRaster(request());
    const larger = await renderRaster(request({ widthMm: 50, heightMm: 50 }));

    expect(cached).toBe(first);
    expect(larger).not.toBe(first);
    expect(renderPhoto).toHaveBeenCalledTimes(2);
    expect(rasterCacheSize()).toBe(2);
  });

  it('separates a PNG from a JPEG of the same photo', async () => {
    const png = await renderRaster(request({ preserveAlpha: true }));
    const jpeg = await renderRaster(request());

    expect(png.format).toBe('png');
    expect(jpeg.format).toBe('jpeg');
    expect(png).not.toBe(jpeg);
  });
});
