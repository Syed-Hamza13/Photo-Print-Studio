import { useEffect, useRef } from 'react';
import { useProjectStore } from '../store/useProjectStore.js';
import { getAssetBlob } from '../engines/image/assetRegistry.js';
import { saveAssets, saveProject } from '../services/persistence.js';

const AUTOSAVE_DELAY_MS = 1200;
const persistedAssetIds = new Set();

/**
 * Debounced local autosave. Document metadata goes to IndexedDB along with the
 * blobs for assets not stored yet, so a reload can rebuild the sheet — and nothing
 * is ever uploaded.
 *
 * @module hooks/useAutosave
 */
export function useAutosave({ enabled = true, onSaved } = {}) {
  const revision = useProjectStore((state) => state.revision);
  const projectId = useProjectStore((state) => state.id);
  const timer = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;

    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const document = useProjectStore.getState().getDocument();
      const pending = Object.keys(document.assets).filter((id) => !persistedAssetIds.has(id));
      const entries = pending
        .map((id) => ({ id, blob: getAssetBlob(id) }))
        .filter((entry) => entry.blob);

      const ok = await saveProject(document);
      if (!ok) return;
      if (entries.length) {
        await saveAssets(entries);
        for (const entry of entries) persistedAssetIds.add(entry.id);
      }
      onSaved?.(Date.now());
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer.current);
  }, [revision, projectId, enabled, onSaved]);
}
