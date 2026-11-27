import { STORAGE_KEYS } from '../config/appConfig.js';

/**
 * Local project persistence.
 *
 * Photographs never leave the browser and are never sent to a server for
 * storage, so a saved project lives in IndexedDB: one record per document
 * (serialisable only) plus one record per image blob keyed by asset id.
 *
 * @module services/persistence
 */

const DB_NAME = STORAGE_KEYS.indexedDb;
const DB_VERSION = 1;
const PROJECT_STORE = 'projects';
const ASSET_STORE = 'assets';

let databasePromise = null;

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable'));
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(ASSET_STORE)) {
        db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });

  return databasePromise;
}

async function run(storeName, mode, callback) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = callback(store);
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export function isPersistenceAvailable() {
  return typeof indexedDB !== 'undefined';
}

/** @returns {Promise<{id:string,name:string,updatedAt:number,pageCount:number,photoCount:number}[]>} */
export async function listProjects() {
  if (!isPersistenceAvailable()) return [];
  try {
    const records = await run(PROJECT_STORE, 'readonly', (store) => store.getAll());
    return records
      .map(({ id, name, updatedAt, assetIds, pageCount }) => ({
        id,
        name,
        updatedAt,
        pageCount: pageCount ?? 1,
        photoCount: assetIds?.length ?? 0,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveProject(document) {
  if (!isPersistenceAvailable()) return false;
  const assetIds = Object.keys(document.assets ?? {});
  try {
    await run(PROJECT_STORE, 'readwrite', (store) =>
      store.put({ ...document, id: document.id, assetIds, savedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function loadProject(projectId) {
  if (!isPersistenceAvailable()) return null;
  try {
    return (await run(PROJECT_STORE, 'readonly', (store) => store.get(projectId))) ?? null;
  } catch {
    return null;
  }
}

export async function deleteProject(projectId) {
  if (!isPersistenceAvailable()) return false;
  const record = await loadProject(projectId);
  try {
    await run(PROJECT_STORE, 'readwrite', (store) => store.delete(projectId));
    for (const assetId of record?.assetIds ?? []) {
      // IndexedDB serialises writes on one store anyway; issuing them together only
      // makes the failure case harder to attribute.
      // eslint-disable-next-line no-await-in-loop
      await run(ASSET_STORE, 'readwrite', (store) => store.delete(assetId));
    }
    return true;
  } catch {
    return false;
  }
}

/** Stores the raw bytes behind each asset so a reload can rebuild the sheet. */
export async function saveAssets(entries) {
  if (!isPersistenceAvailable()) return 0;
  let saved = 0;
  for (const { id, blob } of entries) {
    if (!blob) continue;
    try {
      // eslint-disable-next-line no-await-in-loop
      await run(ASSET_STORE, 'readwrite', (store) => store.put({ id, blob }));
      saved += 1;
    } catch {
      // A single oversized image must not lose the whole project.
    }
  }
  return saved;
}

export async function loadAssetBlob(assetId) {
  if (!isPersistenceAvailable()) return null;
  try {
    const record = await run(ASSET_STORE, 'readonly', (store) => store.get(assetId));
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function loadProjectAssets(document) {
  const assets = new Map();
  for (const assetId of Object.keys(document.assets ?? {})) {
    // eslint-disable-next-line no-await-in-loop
    const blob = await loadAssetBlob(assetId);
    if (blob) assets.set(assetId, blob);
  }
  return assets;
}

export async function forgetAssets(assetIds) {
  for (const assetId of assetIds) {
    // eslint-disable-next-line no-await-in-loop
    await run(ASSET_STORE, 'readwrite', (store) => store.delete(assetId)).catch(() => {});
  }
}

export async function clearAllProjects() {
  if (!isPersistenceAvailable()) return;
  await Promise.all([
    run(PROJECT_STORE, 'readwrite', (store) => store.clear()).catch(() => {}),
    run(ASSET_STORE, 'readwrite', (store) => store.clear()).catch(() => {}),
  ]);
}

/** Small helper so the UI can explain why saving is inert on old browsers. */
export function persistenceNotice() {
  return isPersistenceAvailable()
    ? 'Projects and photos are saved in this browser only.'
    : 'This browser cannot store projects locally. Photos stay in memory until you close the tab.';
}
