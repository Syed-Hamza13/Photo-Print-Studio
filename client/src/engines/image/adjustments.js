import { DEFAULT_ADJUSTMENTS } from '@photoprint/shared';

/**
 * Pixel-level image adjustments as pure functions over an RGBA buffer.
 *
 * The same implementation backs the on-screen preview and the high-resolution
 * export, which is what keeps "what you see" honest against "what prints"
 * without ever feeding a screen canvas into the PDF. Buffers are mutated in
 * place because they are freshly allocated raster frames, never source assets.
 *
 * Every control is centred on 0 (neutral) except `sharpness` and `grayscale`,
 * which start at 0 meaning "off".
 *
 * @module engines/image/adjustments
 */

const clamp = (value) => (value < 0 ? 0 : value > 255 ? 255 : value);

/** Rec. 709 luma, matching what displays and print RIPs treat as brightness. */
function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {Object} adjustments @returns {boolean} true when the buffer can be copied straight through */
export function hasAdjustments(adjustments) {
  if (!adjustments) return false;
  return Object.keys(DEFAULT_ADJUSTMENTS).some(
    (key) => Number.isFinite(adjustments[key]) && adjustments[key] !== DEFAULT_ADJUSTMENTS[key],
  );
}

/**
 * Applies a point-wise transfer curve. Order is fixed so two sessions with the
 * same parameters produce identical bytes.
 *
 * @param {{data:Uint8ClampedArray,width:number,height:number}} frame
 * @param {AdjustmentSet} adjustments
 * @returns {{data:Uint8ClampedArray,width:number,height:number}} the same frame
 */
export function applyAdjustments(frame, adjustments) {
  if (!frame || !hasAdjustments(adjustments)) return frame;

  const a = { ...DEFAULT_ADJUSTMENTS, ...adjustments };
  const exposureFactor = 2 ** (a.exposure / 100);
  const brightnessAdd = (a.brightness / 100) * 64;
  const contrastFactor = 1 + a.contrast / 100;
  const saturationFactor = 1 + a.saturation / 100;
  const warmth = (a.warmth / 100) * 40;
  const grayMix = a.grayscale / 100;
  const pixels = frame.data;

  for (let i = 0; i < pixels.length; i += 4) {
    let r = pixels[i];
    let g = pixels[i + 1];
    let b = pixels[i + 2];

    r *= exposureFactor;
    g *= exposureFactor;
    b *= exposureFactor;

    r += brightnessAdd;
    g += brightnessAdd;
    b += brightnessAdd;

    r = (r - 128) * contrastFactor + 128;
    g = (g - 128) * contrastFactor + 128;
    b = (b - 128) * contrastFactor + 128;

    r += warmth;
    b -= warmth;

    if (saturationFactor !== 1) {
      const level = luma(r, g, b);
      r = level + (r - level) * saturationFactor;
      g = level + (g - level) * saturationFactor;
      b = level + (b - level) * saturationFactor;
    }

    if (grayMix > 0) {
      const level = luma(r, g, b);
      r += (level - r) * grayMix;
      g += (level - g) * grayMix;
      b += (level - b) * grayMix;
    }

    pixels[i] = clamp(r);
    pixels[i + 1] = clamp(g);
    pixels[i + 2] = clamp(b);
  }

  if (a.sharpness > 0) applyUnsharpMask(frame, a.sharpness / 100);
  return frame;
}

/**
 * Unsharp mask: sharpen = base + amount * (base - boxBlur3x3). Alpha is left
 * untouched so PNG transparency survives.
 *
 * @param {{data:Uint8ClampedArray,width:number,height:number}} frame
 * @param {number} amount 0..1
 */
export function applyUnsharpMask(frame, amount) {
  const { data, width, height } = frame;
  const source = new Uint8ClampedArray(data);
  const radius = 1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let dy = -radius; dy <= radius; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const n = (ny * width + nx) * 4;
          sumR += source[n];
          sumG += source[n + 1];
          sumB += source[n + 2];
          count += 1;
        }
      }

      data[offset] = clamp(source[offset] + amount * (source[offset] - sumR / count));
      data[offset + 1] = clamp(source[offset + 1] + amount * (source[offset + 1] - sumG / count));
      data[offset + 2] = clamp(source[offset + 2] + amount * (source[offset + 2] - sumB / count));
    }
  }
  return frame;
}

/**
 * Serialisable identity for a rasterisation cache key. Uses fixed precision so
 * two logically identical edit sets always hit the same entry.
 * @param {AdjustmentSet} adjustments
 * @returns {string}
 */
export function adjustmentsSignature(adjustments) {
  if (!adjustments) return 'none';
  return Object.keys(DEFAULT_ADJUSTMENTS)
    .map((key) => `${key}:${Number.isFinite(adjustments[key]) ? adjustments[key] : 0}`)
    .join('|');
}
