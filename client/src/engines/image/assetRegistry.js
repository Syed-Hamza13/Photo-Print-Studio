/**
 * Holds the decoded source images outside of React state.
 *
 * Store state stays serialisable (ids, sizes, edit parameters); the binaries live
 * here. That is what lets a 20 MB upload sit in the project without being copied
 * into every undo snapshot, and it is why the export can always reach the original
 * pixels instead of a preview.
 *
 * @module engines/image/assetRegistry
 */

/** Bitmaps are heavy, so only the most recently used stay decoded. */
const MAX_DECODED_ASSETS = 6;

/** @type {Map<string,{blob:Blob,meta:Object,url?:string}>} */
const entries = new Map();

/** @type {Map<string,Promise<ImageBitmap>>} */
const decoded = new Map();

/** @type {string[]} */
const recentlyUsed = [];

function touch(id) {
  const index = recentlyUsed.indexOf(id);
  if (index !== -1) recentlyUsed.splice(index, 1);
  recentlyUsed.push(id);

  while (recentlyUsed.length > MAX_DECODED_ASSETS) {
    const evictId = recentlyUsed.shift();
    const promise = decoded.get(evictId);
    decoded.delete(evictId);
    promise?.then((bitmap) => bitmap?.close?.()).catch(() => {});
  }
}

/**
 * Registers an uploaded file. The blob is kept by reference — never re-encoded —
 * so the original bytes remain available for export.
 *
 * @param {{id:string,blob:Blob,meta:Object}} entry
 */
export function registerAsset({ id, blob, meta }) {
  entries.set(id, { blob, meta });
}

/** @param {string} id @returns {{blob:Blob,meta:Object}|undefined} */
export function getAssetEntry(id) {
  return entries.get(id);
}

/**
 * Raw uploaded bytes, for handing to a worker without decoding first.
 * @param {string} id @returns {Blob}
 */
export function getAssetBlob(id) {
  const entry = entries.get(id);
  if (!entry) throw new Error(`Unknown asset: ${id}`);
  return entry.blob;
}

/** @param {string} id */
export function releaseAsset(id) {
  const entry = entries.get(id);
  if (entry?.url) URL.revokeObjectURL(entry.url);
  entries.delete(id);
  const promise = decoded.get(id);
  decoded.delete(id);
  promise?.then((bitmap) => bitmap?.close?.()).catch(() => {});
  const index = recentlyUsed.indexOf(id);
  if (index !== -1) recentlyUsed.splice(index, 1);
}

export function clearAssets() {
  for (const id of [...entries.keys()]) releaseAsset(id);
}

/**
 * Object URL for the raw file, used by the photo library thumbnails. Created on
 * demand and revoked with the asset.
 * @param {string} id
 * @returns {string}
 */
export function getAssetUrl(id) {
  const entry = entries.get(id);
  if (!entry) throw new Error(`Unknown asset: ${id}`);
  if (!entry.url) entry.url = URL.createObjectURL(entry.blob);
  return entry.url;
}

/**
 * Decodes the original bytes into an ImageBitmap with EXIF orientation applied
 * once, so rotation parameters are never fighting camera metadata.
 *
 * @param {string} id
 * @returns {Promise<ImageBitmap>}
 */
export async function getAssetBitmap(id) {
  const cached = decoded.get(id);
  if (cached) {
    touch(id);
    return cached;
  }

  const entry = entries.get(id);
  if (!entry) throw new Error(`Unknown asset: ${id}`);

  const promise = createImageBitmap(entry.blob, { imageOrientation: 'from-image' });
  decoded.set(id, promise);
  touch(id);
  return promise;
}

/** Test/debug introspection. */
export function assetRegistryStats() {
  return { registered: entries.size, decoded: decoded.length };
}
