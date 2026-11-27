import { stat } from 'node:fs/promises';
import sharp from 'sharp';
import { SUPPORTED_MIME_TYPES, validateImageFile } from '@photoprint/shared';
import { LIMITS } from '../config.js';
import { ApiError, ProcessingTimeoutError, UnsupportedMediaTypeError, ValidationError } from '../errors.js';
import { createResultFile, removeScratchFile } from '../utils/scratchFiles.js';

/**
 * Decoding and re-encoding with sharp.
 *
 * The editor renders photographs in the browser; this service exists so a caller
 * outside the browser can get the same guarantees for a file: the bytes really
 * decode, the declared size matches what the decoder found, EXIF rotation is
 * baked in, and transparency survives. Encoding always re-encodes into a scratch
 * file, so the response reports `recompressed: true` rather than pretending the
 * original bytes came back.
 *
 * Deliberately absent: brightness/contrast/crop. Those belong to the single
 * raster pipeline in `client/src/engines/image/pipeline.js`, and a second
 * implementation of them here would be a second truth about what a print looks
 * like.
 *
 * @module server/services/imageProcessor
 */

const MIME_BY_FORMAT = Object.freeze({
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
});

const JPEG_QUALITY_DEFAULT = 95;

/**
 * sharp's own pixel ceiling is disabled so the limit that fires is the project's,
 * with the project's message, instead of a library default.
 */
const INPUT_OPTIONS = Object.freeze({ limitInputPixels: false, failOn: 'error' });

/**
 * Runs `task` and rejects with a 504 if it outlives the configured budget, so a
 * pathological image cannot pin a worker indefinitely.
 *
 * @template T
 * @param {() => Promise<T>} task
 * @param {number} [ms]
 * @returns {Promise<T>}
 */
export async function withTimeout(task, ms = LIMITS.processingTimeoutMs) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(task),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new ProcessingTimeoutError()), ms);
        timer.unref?.();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function clampQuality(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return JPEG_QUALITY_DEFAULT;
  return Math.max(1, Math.min(100, Math.round(number)));
}

/**
 * Reads only the header of an image: enough to prove it decodes and to know what
 * it is, without holding its pixels.
 *
 * @param {string|Uint8Array} input
 * @returns {Promise<{mime:string,widthPx:number,heightPx:number,hasAlpha:boolean,orientation:number,megapixels:number}>}
 */
export async function probeImage(input) {
  const metadata = await withTimeout(async () => {
    try {
      return await sharp(input, INPUT_OPTIONS).metadata();
    } catch {
      throw new UnsupportedMediaTypeError('These bytes could not be decoded as a JPEG, PNG or WEBP image.');
    }
  });

  const mime = MIME_BY_FORMAT[metadata.format];
  if (!mime || !SUPPORTED_MIME_TYPES[mime]) {
    throw new UnsupportedMediaTypeError(`"${metadata.format ?? 'unknown'}" is not a supported image format.`);
  }

  const widthPx = metadata.width ?? 0;
  const heightPx = metadata.height ?? 0;
  if (widthPx < 1 || heightPx < 1) throw new ValidationError('The image reports no usable dimensions.');

  const megapixels = widthPx * heightPx;
  if (megapixels > LIMITS.maxSourcePixels) {
    throw new ValidationError(
      `${widthPx} x ${heightPx} px exceeds the ${LIMITS.maxSourcePixels.toLocaleString()} pixel working limit.`,
    );
  }

  return {
    mime,
    widthPx,
    heightPx,
    hasAlpha: metadata.hasAlpha ?? metadata.channels === 4,
    orientation: metadata.orientation ?? 1,
    megapixels,
  };
}

/**
 * Per-file verdict for an inspect request. Invalid images come back as a verdict,
 * not an exception, so a batch reports every problem instead of stopping at the
 * first. Server faults still throw.
 *
 * @param {{path:string,name?:string,size?:number}} file
 * @returns {Promise<{valid:boolean,message:string,mime?:string,widthPx?:number,heightPx?:number,hasAlpha?:boolean}>}
 */
export async function inspectUpload({ path, name = '', size = 0 }) {
  try {
    const info = await probeImage(path);
    const verdict = validateImageFile({
      name,
      size,
      detectedMime: info.mime,
      widthPx: info.widthPx,
      heightPx: info.heightPx,
    });
    return { valid: verdict.valid, message: verdict.message, ...info };
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) return { valid: false, message: error.message };
    throw error;
  }
}

/**
 * Decodes an upload, applies its EXIF orientation, strips the metadata the person
 * did not ask to publish, and writes an image the client can fetch from scratch.
 *
 * @param {{path:string,format?:'source'|'png'|'jpeg',quality?:number}} input
 * @returns {Promise<{name:string,mime:string,widthPx:number,heightPx:number,hasAlpha:boolean,bytes:number,recompressed:true,metadataStripped:true}>}
 */
export async function normaliseUpload({ path, format = 'source', quality }) {
  const source = await probeImage(path);

  const wantsTransparency = source.hasAlpha || source.mime === 'image/png';
  const target = format === 'png' || format === 'jpeg' ? format : wantsTransparency ? 'png' : 'jpeg';
  if (target === 'jpeg' && source.hasAlpha) {
    throw new ValidationError('This image has transparency, which JPEG cannot store. Request PNG instead.');
  }

  const result = await createResultFile(target === 'jpeg' ? 'image/jpeg' : 'image/png');

  try {
    await withTimeout(async () => {
      const pipeline = sharp(path, INPUT_OPTIONS).rotate();
      if (target === 'jpeg') {
        await pipeline
          .jpeg({ quality: clampQuality(quality), chromaSubsampling: '4:4:4' })
          .toFile(result.path);
      } else {
        await pipeline.png({ compressionLevel: 9 }).toFile(result.path);
      }
    });

    const info = await probeImage(result.path);
    const { size } = await stat(result.path);
    return {
      name: result.name,
      mime: info.mime,
      widthPx: info.widthPx,
      heightPx: info.heightPx,
      hasAlpha: info.hasAlpha,
      bytes: size,
      recompressed: true,
      metadataStripped: true,
      expiresAfterMs: LIMITS.maxScratchAgeMs,
    };
  } catch (error) {
    await removeScratchFile(result.path);
    throw error;
  }
}
