import { create } from 'zustand';
import {
  DEFAULT_ADJUSTMENTS,
  DEFAULT_ARRANGEMENT_MODE,
  DEFAULT_BORDER,
  DEFAULT_CROP,
  DEFAULT_EXPORT_DPI,
  DEFAULT_PAPER,
  DEFAULT_PAPER_PRESET_ID,
  DEFAULT_PHOTO_PRESET_ID,
  DEFAULT_UNIT,
  EDIT_HISTORY_LIMIT,
  PDF_STANDARD,
  PHOTO_PRESETS,
  PAPER_PRESETS,
  ORIENTATION,
} from '@photoprint/shared';
import { newId } from '../utils/id.js';

/**
 * The editable document.
 *
 * This store owns everything that must be undoable and everything that must be
 * savable: paper settings, photo groups, per-asset editing parameters and the
 * serialisable asset metadata. Image binaries deliberately live in
 * `engines/image/assetRegistry`, so an undo snapshot never copies a photograph.
 *
 * @module store/useProjectStore
 */

const editableSlice = (state) => ({
  paper: state.paper,
  groups: state.groups,
  edits: state.edits,
  assets: state.assets,
  arrangementMode: state.arrangementMode,
  dpi: state.dpi,
});

function defaultEdits() {
  return {
    crop: { ...DEFAULT_CROP },
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    border: { ...DEFAULT_BORDER },
    texts: [],
  };
}

function blankProject(name = 'Untitled sheet') {
  const preset = PAPER_PRESETS.find((item) => item.id === DEFAULT_PAPER_PRESET_ID) ?? PDF_STANDARD.A4;
  return {
    id: newId('project'),
    name,
    updatedAt: Date.now(),
    paper: { ...DEFAULT_PAPER, presetId: preset.id, widthMm: preset.widthMm, heightMm: preset.heightMm },
    assets: {},
    edits: {},
    groups: [],
    dpi: DEFAULT_EXPORT_DPI,
    unit: DEFAULT_UNIT,
    arrangementMode: DEFAULT_ARRANGEMENT_MODE,
  };
}

export const useProjectStore = create((set, get) => ({
  ...blankProject(),
  past: [],
  future: [],
  revision: 0,

  /**
   * Applies a document change and records it for undo.
   * @param {(draft:Object)=>Object} mutator returns the new editable slice
   * @param {{history?:boolean,label?:string}} [options]
   */
  commit(mutator, options = {}) {
    const state = get();
    const next = mutator(editableSlice(state));
    const history = options.history !== false;

    set({
      ...next,
      updatedAt: Date.now(),
      revision: state.revision + 1,
      past: history ? [...state.past, editableSlice(state)].slice(-EDIT_HISTORY_LIMIT) : state.past,
      future: history ? [] : state.future,
    });
  },

  undo() {
    const state = get();
    if (!state.past.length) return false;
    const previous = state.past[state.past.length - 1];
    set({
      ...previous,
      past: state.past.slice(0, -1),
      future: [editableSlice(state), ...state.future].slice(0, EDIT_HISTORY_LIMIT),
      updatedAt: Date.now(),
      revision: state.revision + 1,
    });
    return true;
  },

  redo() {
    const state = get();
    if (!state.future.length) return false;
    const [next, ...rest] = state.future;
    set({
      ...next,
      past: [...state.past, editableSlice(state)].slice(-EDIT_HISTORY_LIMIT),
      future: rest,
      updatedAt: Date.now(),
      revision: state.revision + 1,
    });
    return true;
  },

  newProject(name) {
    set({ ...blankProject(name), past: [], future: [], revision: get().revision + 1 });
  },

  rename(name) {
    get().commit((draft) => ({ ...draft, name }), { history: false });
  },

  // ---------------------------------------------------------------- paper

  setPaper(patch) {
    get().commit((draft) => ({ ...draft, paper: { ...draft.paper, ...patch } }));
  },

  applyPaperPreset(presetId) {
    const preset = PAPER_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    get().commit((draft) => ({
      ...draft,
      paper: {
        ...draft.paper,
        presetId: preset.id,
        widthMm: preset.widthMm,
        heightMm: preset.heightMm,
        orientation: draft.paper.orientation ?? ORIENTATION.PORTRAIT,
      },
    }));
  },

  setOrientation(orientation) {
    get().commit((draft) => ({ ...draft, paper: { ...draft.paper, orientation } }));
  },

  setMargin(axis, mm) {
    get().commit((draft) => ({
      ...draft,
      paper: { ...draft.paper, marginsMm: { ...draft.paper.marginsMm, [axis]: mm } },
    }));
  },

  setSpacing(axis, mm) {
    get().commit((draft) => ({
      ...draft,
      paper: { ...draft.paper, spacingMm: { ...draft.paper.spacingMm, [axis]: mm } },
    }));
  },

  setAlignment(axis, value) {
    get().commit((draft) => ({
      ...draft,
      paper: { ...draft.paper, alignment: { ...draft.paper.alignment, [axis]: value } },
    }));
  },

  setPaperBackground(color) {
    get().commit((draft) => ({ ...draft, paper: { ...draft.paper, backgroundColor: color } }));
  },

  setDpi(dpi) {
    get().commit((draft) => ({ ...draft, dpi }));
  },

  setUnit(unit) {
    set({ unit });
  },

  setArrangementMode(arrangementMode) {
    get().commit((draft) => ({ ...draft, arrangementMode }));
  },

  // --------------------------------------------------------------- assets

  addAsset(asset) {
    get().commit((draft) => ({
      ...draft,
      assets: { ...draft.assets, [asset.id]: asset },
      edits: { ...draft.edits, [asset.id]: defaultEdits() },
    }));
  },

  addAssets(assets) {
    get().commit((draft) => {
      const nextAssets = { ...draft.assets };
      const nextEdits = { ...draft.edits };
      for (const asset of assets) {
        nextAssets[asset.id] = asset;
        nextEdits[asset.id] = defaultEdits();
      }
      return { assets: nextAssets, edits: nextEdits };
    });
  },

  removeAsset(assetId) {
    get().commit((draft) => {
      const assets = { ...draft.assets };
      const edits = { ...draft.edits };
      delete assets[assetId];
      delete edits[assetId];
      return {
        assets,
        edits,
        groups: draft.groups
          .map((group) => ({ ...group, assetIds: group.assetIds.filter((id) => id !== assetId) }))
          .filter((group) => group.assetIds.length > 0 || group.quantity === 0),
      };
    });
  },

  /** Swaps the bytes behind an id while keeping the edit parameters. */
  replaceAsset(assetId, asset) {
    get().commit((draft) => ({
      ...draft,
      assets: { ...draft.assets, [assetId]: { ...asset, id: assetId } },
      edits: { ...draft.edits, [assetId]: defaultEdits() },
    }));
  },

  resetEdits(assetId) {
    get().commit((draft) => ({ ...draft, edits: { ...draft.edits, [assetId]: defaultEdits() } }));
  },

  /**
   * @param {string} assetId
   * @param {Partial<PhotoEdits>} patch shallow merge; nested keys replace wholly
   * @param {{history?:boolean}} [options] slider drags pass history:false and a
   *   single commit is issued on release
   */
  updateEdits(assetId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      edits: { ...draft.edits, [assetId]: { ...(draft.edits[assetId] ?? defaultEdits()), ...patch } },
    }), options);
  },

  updateCrop(assetId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          crop: { ...DEFAULT_CROP, ...(draft.edits[assetId]?.crop ?? {}), ...patch },
        },
      },
    }), options);
  },

  updateAdjustments(assetId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          adjustments: {
            ...DEFAULT_ADJUSTMENTS,
            ...(draft.edits[assetId]?.adjustments ?? {}),
            ...patch,
          },
        },
      },
    }), options);
  },

  updateBorder(assetId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          border: { ...DEFAULT_BORDER, ...(draft.edits[assetId]?.border ?? {}), ...patch },
        },
      },
    }), options);
  },

  addText(assetId, text) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          texts: [...(draft.edits[assetId]?.texts ?? []), { id: newId('text'), ...text }],
        },
      },
    }));
  },

  updateText(assetId, textId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          texts: (draft.edits[assetId]?.texts ?? []).map((text) =>
            text.id === textId ? { ...text, ...patch } : text,
          ),
        },
      },
    }), options);
  },

  removeText(assetId, textId) {
    get().commit((draft) => ({
      ...draft,
      edits: {
        ...draft.edits,
        [assetId]: {
          ...(draft.edits[assetId] ?? defaultEdits()),
          texts: (draft.edits[assetId]?.texts ?? []).filter((text) => text.id !== textId),
        },
      },
    }));
  },

  // --------------------------------------------------------------- groups

  addGroup(patch = {}) {
    const preset = PHOTO_PRESETS.find((item) => item.id === DEFAULT_PHOTO_PRESET_ID);
    const group = {
      id: newId('group'),
      name: patch.name ?? `Person ${get().groups.length + 1}`,
      enabled: true,
      quantity: patch.quantity ?? 8,
      widthMm: patch.widthMm ?? preset.widthMm,
      heightMm: patch.heightMm ?? preset.heightMm,
      assetIds: patch.assetIds ?? [],
      overrides: [],
      border: patch.border ?? { ...DEFAULT_BORDER, mode: 'none', thicknessMm: 0 },
    };
    get().commit((draft) => ({ ...draft, groups: [...draft.groups, group] }));
    return group.id;
  },

  updateGroup(groupId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) => (group.id === groupId ? { ...group, ...patch } : group)),
    }), options);
  },

  removeGroup(groupId) {
    get().commit((draft) => ({ ...draft, groups: draft.groups.filter((group) => group.id !== groupId) }));
  },

  duplicateGroup(groupId) {
    const source = get().groups.find((group) => group.id === groupId);
    if (!source) return null;
    const copy = { ...source, id: newId('group'), name: `${source.name} copy`, overrides: [] };
    get().commit((draft) => {
      const index = draft.groups.findIndex((group) => group.id === groupId);
      const groups = [...draft.groups];
      groups.splice(index + 1, 0, copy);
      return { ...draft, groups };
    });
    return copy.id;
  },

  reorderGroup(fromIndex, toIndex) {
    get().commit((draft) => {
      const groups = [...draft.groups];
      if (fromIndex < 0 || fromIndex >= groups.length || toIndex < 0 || toIndex >= groups.length) return draft;
      const [moved] = groups.splice(fromIndex, 1);
      groups.splice(toIndex, 0, moved);
      return { ...draft, groups };
    });
  },

  toggleGroup(groupId) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) => (group.id === groupId ? { ...group, enabled: !group.enabled } : group)),
    }));
  },

  /**
   * Border is a print decision: it changes the area the layout engine must
   * reserve, so it lives on the group and every copy shares it.
   */
  setGroupBorder(groupId, patch, options) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) => {
        if (group.id !== groupId) return group;
        return { ...group, border: { mode: 'none', thicknessMm: 0, ...DEFAULT_BORDER, ...(group.border ?? {}), ...patch } };
      }),
    }), options);
  },

  /** Replaces the photo sources of a group, keeping the quantity sensible. */
  setGroupAssets(groupId, assetIds) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) =>
        group.id === groupId ? { ...group, assetIds: [...assetIds] } : group,
      ),
    }));
  },

  setGroupOverride(groupId, override) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) => {
        if (group.id !== groupId) return group;
        const overrides = group.overrides.filter((item) => item.slotIndex !== override.slotIndex);
        return { ...group, overrides: [...overrides, override] };
      }),
    }));
  },

  clearGroupOverrides(groupId) {
    get().commit((draft) => ({
      ...draft,
      groups: draft.groups.map((group) => (group.id === groupId ? { ...group, overrides: [] } : group)),
    }));
  },

  // ------------------------------------------------------------ migration

  getDocument() {
    const state = get();
    return {
      id: state.id,
      name: state.name,
      updatedAt: state.updatedAt,
      paper: state.paper,
      assets: state.assets,
      edits: state.edits,
      groups: state.groups,
      dpi: state.dpi,
      unit: state.unit,
      arrangementMode: state.arrangementMode,
    };
  },

  loadDocument(document) {
    set({
      ...blankProject(document.name),
      ...document,
      past: [],
      future: [],
      revision: get().revision + 1,
    });
  },
}));

export { defaultEdits, blankProject };
