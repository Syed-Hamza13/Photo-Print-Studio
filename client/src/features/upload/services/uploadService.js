import { fileExtensionOf, SUPPORTED_EXTENSIONS, validateImageFile, UPLOAD_LIMITS } from '@photoprint/shared';
import { detectAlpha, sniffImageType } from '../../../utils/imageMetadata.js';
import { InvalidImageError, UnsupportedFormatError } from '../../../utils/errors.js';
import { newId } from '../../../utils/id.js';

/**
 * Turns a browser File into an immutable asset record plus a registered binary.
 *
 * Order matters for safety and honesty:
 *   1. extension gate (cheap rejection)
 *   2. byte signature (never trust the extension or File.type)
 *   3. full decode with EXIF orientation applied
 *   4. alpha probe
 *
 * @module features/upload/services/uploadService
 */

/**
 * @param {File} file
 * @returns {Promise<PhotoAsset>}
 * @throws {UnsupportedFormatError|InvalidImageError}
 */
export async function ingestFile(file) {
  const extension = fileExtensionOf(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw new UnsupportedFormatError(`Unsupported file type: ${extension || 'unknown'}`, {
      userMessage: `"${file.name}" is not a JPG, PNG or WEBP image.`,
    });
  }

  if (file.size > UPLOAD_LIMITS.maxBytesPerFile) {
    throw new InvalidImageError(`File too large: ${file.size} bytes`, {
      userMessage: `"${file.name}" is larger than ${Math.round(UPLOAD_LIMITS.maxBytesPerFile / 1024 / 1024)} MB.`,
    });
  }

  const sniffed = await sniffImageType(file);
  if (!sniffed.mime) {
    throw new InvalidImageError(`Signature check failed for ${file.name}`, {
      userMessage: `"${file.name}" is not a readable image file — it may be corrupted.`,
    });
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (error) {
    throw new InvalidImageError(`Decode failed: ${error.message}`, {
      userMessage: `"${file.name}" could not be decoded. The file may be corrupted or truncated.`,
    });
  }

  const widthPx = bitmap.width;
  const heightPx = bitmap.height;

  const verdict = validateImageFile(
    { name: file.name, size: file.size, detectedMime: sniffed.mime, widthPx, heightPx },
    UPLOAD_LIMITS,
  );
  if (!verdict.valid) {
    bitmap.close?.();
    throw new InvalidImageError(verdict.message, { userMessage: `"${file.name}": ${verdict.message}` });
  }

  const hasAlpha = sniffed.mime !== 'image/jpeg' ? await detectAlpha(bitmap) : false;
  bitmap.close?.();

  return {
    id: newId('asset'),
    name: file.name,
    mimeType: sniffed.mime,
    extension: sniffed.extension,
    widthPx,
    heightPx,
    byteSize: file.size,
    hasAlpha,
    createdAt: Date.now(),
    blob: file,
  };
}

/**
 * Replaces the bytes behind an existing id, keeping its editing parameters.
 * @param {File} file
 * @param {PhotoAsset} existing
 * @returns {Promise<PhotoAsset>}
 */
export async function ingestReplacement(file, existing) {
  const next = await ingestFile(file);
  return { ...next, id: existing.id, name: existing.name || next.name };
}

/**
 * @param {FileList|File[]} files
 * @returns {{accepted:File[],rejected:{name:string,reason:string}[]}}
 */
export function partitionFiles(files) {
  const accepted = [];
  const rejected = [];

  for (const file of Array.from(files)) {
    const extension = fileExtensionOf(file.name);
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      rejected.push({ name: file.name, reason: 'Only JPG, JPEG, PNG and WEBP are supported.' });
    } else if (file.size > UPLOAD_LIMITS.maxBytesPerFile) {
      rejected.push({ name: file.name, reason: `Larger than ${Math.round(UPLOAD_LIMITS.maxBytesPerFile / 1024 / 1024)} MB.` });
    } else if (accepted.length >= UPLOAD_LIMITS.maxFilesPerBatch) {
      rejected.push({ name: file.name, reason: `Only ${UPLOAD_LIMITS.maxFilesPerBatch} files per batch.` });
    } else {
      accepted.push(file);
    }
  }

  return { accepted, rejected };
}
