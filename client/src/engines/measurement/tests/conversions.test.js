import { describe, expect, it } from 'vitest';
import {
  cmToMm,
  convertLength,
  formatLength,
  fromMillimetres,
  inchesToMm,
  mmToCm,
  mmToInches,
  mmToPixels,
  mmToPoints,
  pointsToMm,
  pixelsToMm,
  round,
  toMillimetres,
} from '../conversions.js';

/**
 * The mandated print-accuracy contract. Every assertion here is a physical
 * guarantee the exported PDF relies on.
 */
describe('measurement conversions', () => {
  it('uses the exact inch definition', () => {
    expect(inchesToMm(1)).toBe(25.4);
    expect(mmToInches(25.4)).toBeCloseTo(1, 12);
    expect(mmToInches(0)).toBe(0);
  });

  it('converts centimetres without drift', () => {
    expect(mmToCm(45)).toBe(4.5);
    expect(cmToMm(4.5)).toBe(45);
    expect(cmToMm(mmToCm(123.456))).toBeCloseTo(123.456, 9);
  });

  it('derives PDF points as mm x 72 / 25.4', () => {
    expect(mmToPoints(25.4)).toBe(72);
    expect(mmToPoints(0)).toBe(0);
    expect(mmToPoints(210)).toBeCloseTo(595.2755905511811, 9);
    expect(mmToPoints(297)).toBeCloseTo(841.8897637795276, 9);
    expect(mmToPoints(297)).toBeCloseTo(841.8897637795276, 9);
    expect(mmToPoints(420)).toBeCloseTo(1190.5511811023623, 9);
  });

  it('round-trips points back to millimetres', () => {
    for (const mm of [35, 45, 50, 210, 297, 420, 0.5]) {
      expect(pointsToMm(mmToPoints(mm))).toBeCloseTo(mm, 9);
    }
  });

  it('produces the spec target rasters at 300 and 600 DPI', () => {
    expect(mmToPixels(35, 300)).toBe(413);
    expect(mmToPixels(45, 300)).toBe(531);
    expect(mmToPixels(35, 600)).toBe(827);
    expect(mmToPixels(45, 600)).toBe(1063);
    expect(mmToPixels(50, 300)).toBe(591);
  });

  it('never returns a zero or negative raster dimension', () => {
    expect(mmToPixels(0, 300)).toBe(1);
    expect(mmToPixels(-10, 300)).toBe(1);
  });

  it('inverts pixel conversions at a reference DPI', () => {
    expect(pixelsToMm(413, 300)).toBeCloseTo(34.9673, 3);
    expect(pixelsToMm(mmToPixels(45, 300), 300)).toBeCloseTo(45, 1);
  });

  it('treats pixels as unit-only when converting lengths', () => {
    expect(toMillimetres(413, 'px', { dpi: 300 })).toBeCloseTo(pixelsToMm(413, 300), 9);
    expect(fromMillimetres(35, 'px', { dpi: 300 })).toBe(413);
  });

  it('throws for an unsupported unit instead of guessing', () => {
    expect(() => toMillimetres(1, 'furlong')).toThrow(RangeError);
    expect(() => fromMillimetres(1, 'furlong')).toThrow(RangeError);
  });

  it('keeps the physical value stable across a display-unit change', () => {
    expect(convertLength(35, 'mm', 'mm')).toBe(35);
    expect(convertLength(35, 'mm', 'cm')).toBeCloseTo(3.5, 9);
    expect(convertLength(35, 'mm', 'in')).toBeCloseTo(1.3779527559055118, 9);
    expect(convertLength(convertLength(45, 'mm', 'in'), 'in', 'mm')).toBeCloseTo(45, 9);
    expect(convertLength(413, 'px', 'mm', { dpi: 300 })).toBeCloseTo(pixelsToMm(413, 300), 9);
  });

  it('formats display strings without touching stored precision', () => {
    const mm = 35.123456789;
    expect(formatLength(mm)).toBe('35.12 mm');
    expect(formatLength(mm, 'cm')).toBe('3.51 cm');
    expect(formatLength(mm, 'in')).toBe('1.383 in');
    expect(formatLength(mm, 'px', { dpi: 300 })).toBe('415 px');
    expect(formatLength(mm, 'mm', { showUnit: false })).toBe('35.12');
  });

  it('rounds predictably for display', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(595.2755905, 3)).toBe(595.276);
    expect(round(2.5)).toBe(2.5);
  });
});
