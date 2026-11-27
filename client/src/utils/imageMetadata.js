/**
 * Image header sniffing. The extension and `File.type` are both attacker- or
 * camera-controlled, so the first bytes decide what we actually have.
 *
 * @module utils/imageMetadata
 */

const SIGNATURES = [
  { mime: 'image/jpeg', extension: 'jpg', test: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  {
    mime: 'image/png',
    extension: 'png',
    test: (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47,
  },
  {
    mime: 'image/webp',
    extension: 'webp',
    test: (bytes) =>
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP',
  },
];

/**
 * @param {Blob} blob
 * @returns {Promise<{mime:string|null,extension:string}>}
 */
export async function sniffImageType(blob) {
  const header = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const match = SIGNATURES.find((signature) => signature.test(header));
  return match ? { mime: match.mime, extension: match.extension } : { mime: null, extension: '' };
}

/**
 * Reports whether a decoded bitmap actually uses its alpha channel. PNG with a
 * fully opaque image is treated as opaque so it can be embedded as JPEG.
 *
 * @param {ImageBitmap} bitmap
 * @returns {Promise<boolean>}
 */
export async function detectAlpha(bitmap) {
  if (typeof OffscreenCanvas === 'undefined' && typeof document === 'undefined') return false;

  const probeWidth = Math.min(160, bitmap.width);
  const probeHeight = Math.min(160, bitmap.height);
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(probeWidth, probeHeight)
      : Object.assign(document.createElement('canvas'), { width: probeWidth, height: probeHeight });

  const context = canvas.getContext('2d');
  context.clearRect(0, 0, probeWidth, probeHeight);
  context.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, probeWidth, probeHeight);

  const { data } = context.getImageData(0, 0, probeWidth, probeHeight);
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] < 252) return true;
  }
  return false;
}

/** @param {number} bytes @returns {string} */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** exponent).toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}
