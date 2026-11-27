import { describe, expect, it } from 'vitest';
import { assessResolution, effectiveDpi, rasterSizeToMm, targetRasterSize, upscaleFactor } from '../dpi.js';

describe('dpi assessment', () => {
  it('computes effective DPI from pixels and printed width', () => {
    expect(effectiveDpi(413, 35)).toBeCloseTo(300.1, 0);
    expect(effectiveDpi(1024, 35)).toBeCloseTo(743.6, 0);
    expect(effectiveDpi(0, 35)).toBe(0);
    expect(effectiveDpi(413, 0)).toBe(0);
  });

  it('targets the raster size the exporter must produce', () => {
    expect(targetRasterSize(35, 45, 300)).toEqual({ widthPx: 413, heightPx: 531, dpi: 300 });
    expect(targetRasterSize(35, 45, 600)).toEqual({ widthPx: 827, heightPx: 1063, dpi: 600 });
    expect(targetRasterSize(50, 50, 300)).toEqual({ widthPx: 591, heightPx: 591, dpi: 300 });
  });

  it('reports the upscale factor honestly', () => {
    expect(upscaleFactor(413, 35, 300)).toBeCloseTo(1, 3);
    expect(upscaleFactor(207, 35, 300)).toBeCloseTo(2, 1);
    expect(upscaleFactor(826, 35, 300)).toBeCloseTo(0.5, 3);
    expect(upscaleFactor(0, 35, 300)).toBe(Infinity);
  });

  it('accepts a source that genuinely covers the export density', () => {
    const verdict = assessResolution(1200, 35, 300);
    expect(verdict.level).toBe('ok');
    expect(verdict.dpi).toBeGreaterThan(300);
  });

  it('warns when the export raster is interpolated, never claims added detail', () => {
    const verdict = assessResolution(300, 35, 300);
    expect(verdict.level).toBe('warning');
    expect(verdict.message).toMatch(/interpolated/);
    expect(verdict.message).toMatch(/adds no detail/);
    expect(verdict.upscale).toBeGreaterThan(1);
  });

  it('errors below the minimum printable density', () => {
    const verdict = assessResolution(150, 35, 300);
    expect(verdict.level).toBe('error');
    expect(verdict.dpi).toBeLessThan(200);
  });

  it('errors when there is no source at all', () => {
    expect(assessResolution(0, 35, 300).level).toBe('error');
  });

  it('converts a native raster back to its 300 DPI physical size', () => {
    expect(rasterSizeToMm(413, 531, 300)).toEqual({ widthMm: expect.closeTo(35, 1), heightMm: expect.closeTo(45, 1) });
  });
});
