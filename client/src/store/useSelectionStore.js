import { create } from 'zustand';

/**
 * What the canvas currently has selected. Kept separate from the document because
 * selecting something is not an edit and must not appear in undo history.
 *
 * @module store/useSelectionStore
 */

const EMPTY = { kind: 'none', groupId: null, assetId: null, textId: null, slotIndex: null };

export const useSelectionStore = create((set, get) => ({
  ...EMPTY,

  selectPhoto(groupId, assetId, slotIndex = null) {
    set({ kind: 'photo', groupId, assetId, textId: null, slotIndex });
  },

  selectText(groupId, assetId, textId) {
    set({ kind: 'text', groupId, assetId, textId, slotIndex: null });
  },

  clear() {
    if (get().kind === 'none') return;
    set({ ...EMPTY });
  },

  /** @param {{kind:string,assetId?:string,textId?:string}} candidate */
  matches(candidate) {
    const state = get();
    if (state.kind !== candidate.kind) return false;
    if (candidate.assetId !== undefined && state.assetId !== candidate.assetId) return false;
    if (candidate.textId !== undefined && state.textId !== candidate.textId) return false;
    return true;
  },
}));
