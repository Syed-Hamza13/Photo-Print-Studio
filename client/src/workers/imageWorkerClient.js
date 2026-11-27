/**
 * Promise wrapper around `imageWorker.js` with a synchronous fallback.
 *
 * Workers are preferred but never required: in a test environment, or when worker
 * construction is blocked by a strict CSP, callers transparently get main-thread
 * results instead of a broken export.
 *
 * @module workers/imageWorkerClient
 */

const pending = new Map();
let requestCounter = 0;
let worker = null;
let workerFailed = false;

function getWorker() {
  if (workerFailed || typeof Worker === 'undefined' || typeof document === 'undefined') return null;
  if (worker) return worker;

  try {
    worker = new Worker(new URL('./imageWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      const { id, ok, result, error } = event.data ?? {};
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error));
    };
    worker.onerror = (event) => {
      workerFailed = true;
      for (const entry of pending.values()) entry.reject(new Error(event.message ?? 'Image worker failed'));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

/** @returns {boolean} true when rasterisation is running off the main thread */
export function isWorkerActive() {
  return Boolean(worker) && !workerFailed;
}

/**
 * @param {Object} payload see workers/imageWorker.js
 * @returns {Promise<{bytes:Uint8Array,widthPx:number,heightPx:number,upscale:number}>}
 */
export function requestRaster(payload) {
  const instance = getWorker();
  if (!instance) return Promise.resolve(null);

  const id = (requestCounter += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    instance.postMessage({ id, type: 'raster', payload });
  });
}

/** Tells the worker to drop its decoded bitmap for an asset. */
export function releaseRaster(assetId) {
  getWorker()?.postMessage({ id: (requestCounter += 1), type: 'release', payload: { assetId } });
}

export function terminateImageWorker() {
  worker?.terminate();
  worker = null;
  pending.clear();
}
