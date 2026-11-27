import { getAssetBlob, registerAsset } from '../../../engines/image/assetRegistry.js';
import { clearRasterCache } from '../../../engines/image/rasterService.js';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useEditorStore } from '../../../store/useEditorStore.js';
import { useSelectionStore } from '../../../store/useSelectionStore.js';
import { loadProject, loadProjectAssets, saveAssets, saveProject } from '../../../services/persistence.js';
import { newId } from '../../../utils/id.js';

/**
 * Save and restore whole projects.
 *
 * The document (sizes, groups, edit parameters, asset metadata) is JSON; the
 * photograph bytes live beside it in the asset store. Reopening therefore rebuilds
 * the exact sheet — same millimetres, same crops — without any network request.
 *
 * @module features/projects/services/projectService
 */

/** @returns {Promise<{ok:boolean,at:number|null,message?:string}>} */
export async function saveNow() {
  const document = useProjectStore.getState().getDocument();
  const ok = await saveProject(document);
  if (!ok) {
    return { ok: false, at: null, message: 'This browser cannot store projects locally, or its storage is full.' };
  }

  const entries = Object.keys(document.assets)
    .map((id) => ({ id, blob: getAssetBlob(id) }))
    .filter((entry) => entry.blob);
  await saveAssets(entries);

  return { ok: true, at: Date.now() };
}

/**
 * @param {string} projectId
 * @returns {Promise<{ok:boolean,name?:string,missing:number,message?:string}>}
 */
export async function openProject(projectId) {
  const record = await loadProject(projectId);
  if (!record) return { ok: false, missing: 0, message: 'That project is not stored in this browser.' };

  const blobs = await loadProjectAssets(record);
  const document = { ...record };
  delete document.assetIds;
  delete document.savedAt;
  document.id = document.id ?? newId('project');

  clearRasterCache();
  for (const [assetId, blob] of blobs) {
    registerAsset({ id: assetId, blob, meta: document.assets[assetId] });
  }

  useProjectStore.getState().loadDocument(document);
  useEditorStore.getState().setActiveGroup(document.groups?.[0]?.id ?? null);
  useSelectionStore.getState().clear();

  const missing = Object.keys(document.assets ?? {}).length - blobs.size;
  return { ok: true, name: document.name, missing };
}
