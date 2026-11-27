import { useCallback, useState } from 'react';
import { MAX_FILES_PER_BATCH, UPLOAD_BEHAVIOUR } from '../config/uploadConfig.js';
import { ingestFile, ingestReplacement, partitionFiles } from '../features/upload/services/uploadService.js';
import { registerAsset, releaseAsset } from '../engines/image/assetRegistry.js';
import { useProjectStore } from '../store/useProjectStore.js';
import { useEditorStore } from '../store/useEditorStore.js';
import { useToastStore } from '../store/useToastStore.js';
import { toPhotoPrintError } from '../utils/errors.js';
import { uniqueName } from '../utils/id.js';

/**
 * Upload pipeline shared by the toolbar button, the drop zone and the replace
 * action: partition by extension/size, then sniff bytes, decode and register.
 *
 * Photos are added to the active group when one exists, otherwise a new group is
 * created with the passport preset so the sheet is never empty by accident.
 *
 * @module hooks/useFileUpload
 */
export function useFileUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const push = useToastStore((state) => state.push);

  const ingest = useCallback(
    async (files, { targetGroupId } = {}) => {
      const list = Array.from(files ?? []);
      if (!list.length) return { added: 0, groupId: null };

      const { accepted, rejected } = partitionFiles(list);
      for (const item of rejected) {
        push({ kind: 'warning', message: `Skipped ${item.name}`, detail: item.reason });
      }
      if (!accepted.length) return { added: 0, groupId: null };

      const toastId = push({
        message: `Reading ${accepted.length} photo${accepted.length > 1 ? 's' : ''}`,
        kind: 'info',
        progress: 0,
        timeout: null,
      });

      setIsUploading(true);
      const registered = [];
      let processed = 0;

      try {
        for (const file of accepted) {
          try {
            // eslint-disable-next-line no-await-in-loop
            const asset = await ingestFile(file);
            registerAsset({ id: asset.id, blob: asset.blob, meta: asset });
            registered.push(asset);
          } catch (error) {
            const friendly = toPhotoPrintError(error);
            push({ kind: 'error', message: friendly.userMessage, detail: friendly.detail });
          }
          processed += 1;
          useToastStore.getState().update(toastId, { progress: processed / accepted.length });
        }
      } finally {
        setIsUploading(false);
        useToastStore.getState().dismiss(toastId);
      }

      if (!registered.length) return { added: 0, groupId: null };

      const groupId = addAssetsToGroups(registered, { targetGroupId, push });

      push({
        kind: 'success',
        message: `Added ${registered.length} photo${registered.length > 1 ? 's' : ''}`,
        detail: registered
          .slice(0, 3)
          .map((asset) => `${asset.name} ${asset.widthPx}x${asset.heightPx}`)
          .join(', ') + (registered.length > 3 ? `, +${registered.length - 3} more` : ''),
      });

      return { added: registered.length, groupId };
    },
    [push],
  );

  const replaceAsset = useCallback(
    async (assetId, file) => {
      const state = useProjectStore.getState();
      const existing = state.assets[assetId];
      if (!existing) return false;

      try {
        const next = await ingestReplacement(file, existing);
        registerAsset({ id: next.id, blob: next.blob, meta: next });
        state.replaceAsset(assetId, { ...next, blob: undefined });
        push({ kind: 'success', message: `Replaced ${existing.name}` });
        return true;
      } catch (error) {
        const friendly = toPhotoPrintError(error);
        releaseAsset(assetId);
        push({ kind: 'error', message: friendly.userMessage, detail: friendly.detail });
        return false;
      }
    },
    [push],
  );

  return { ingest, replaceAsset, isUploading, maxBatch: MAX_FILES_PER_BATCH };
}

/**
 * Places new assets into the active group, or opens a group named after the first
 * file. The store keeps asset metadata only — the blob lives in the registry.
 */
function addAssetsToGroups(assets, { targetGroupId, push }) {
  const store = useProjectStore.getState();
  const activeGroupId = targetGroupId ?? useEditorStore.getState().activeGroupId;
  const assetRecords = assets.map(({ blob, ...record }) => record);
  const assetIds = assetRecords.map((asset) => asset.id);

  store.addAssets(assetRecords);

  const target = store.groups.find((group) => group.id === activeGroupId);

  if (target) {
    store.setGroupAssets(target.id, [...target.assetIds, ...assetIds]);
    useEditorStore.getState().setActiveGroup(target.id);
    return target.id;
  }

  const freshGroups = useProjectStore.getState().groups;
  const firstName = assets[0].name.replace(/\.[^.]+$/, '');
  const groupId = store.addGroup({
    name: uniqueName(firstName || 'Person 1', freshGroups.map((group) => group.name)),
    quantity: UPLOAD_BEHAVIOUR.defaultQuantity,
    assetIds,
  });
  useEditorStore.getState().setActiveGroup(groupId);

  if (freshGroups.length === 0) {
    push({ kind: 'info', message: 'Created a photo group for these uploads', detail: 'Set the copies and size on the right.' });
  }

  return groupId;
}
