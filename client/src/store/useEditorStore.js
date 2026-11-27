import { create } from 'zustand';
import { ZOOM_LIMITS } from '../config/editorConfig.js';

/**
 * Editor viewport and tool state. Deliberately outside the undo history: zooming
 * or picking the crop tool is not a document change, and it must never alter a
 * physical measurement.
 *
 * @module store/useEditorStore
 */

/** Screen pixels drawn per millimetre at zoom 1 — 4 px/mm is ~102 DPI on screen. */
export const BASE_PIXELS_PER_MM = 4;

/** The three screens the wizard walks through, in order. */
export const WORKFLOW_STEPS = Object.freeze(['upload', 'edit', 'grid']);

/**
 * Zoom is a multiplier of `BASE_PIXELS_PER_MM`, never a pixel-per-millimetre
 * value itself — mixing the two scales the sheet ~4x too large on screen.
 */
export function clampZoom(zoom) {
  return Math.max(ZOOM_LIMITS.min, Math.min(ZOOM_LIMITS.max, zoom));
}

/**
 * Zoom that fits a `widthMm x heightMm` sheet into `availablePx` square pixels,
 * with a little breathing room. The division by `BASE_PIXELS_PER_MM` is the whole
 * point: the viewport is measured in screen pixels, the sheet in millimetres, and
 * zoom is the multiplier between the two.
 */
export function zoomToFitSheet(widthMm, heightMm, availablePx, availablePy) {
  if (!(widthMm > 0) || !(heightMm > 0)) return 1;
  const fillX = availablePx > 0 ? availablePx / (widthMm * BASE_PIXELS_PER_MM) : Infinity;
  const fillY = availablePy > 0 ? availablePy / (heightMm * BASE_PIXELS_PER_MM) : Infinity;
  if (!Number.isFinite(fillX) && !Number.isFinite(fillY)) return 1;
  return clampZoom(Math.min(fillX, fillY) * 0.95);
}

export const useEditorStore = create((set, get) => ({
  activeTool: 'select',
  zoom: 1,
  fitToScreen: true,
  pan: { x: 0, y: 0 },
  previewMode: false,
  activeGroupId: null,
  busy: null,
  viewport: { width: 0, height: 0 },
  step: WORKFLOW_STEPS[0],

  setStep(step) {
    set({ step });
  },

  setTool(activeTool) {
    set({ activeTool });
  },

  setZoom(zoom) {
    set({ zoom: clampZoom(zoom), fitToScreen: false });
  },

  /**
   * Zoom written by the fit-to-window calculation. Unlike `setZoom` it keeps fit
   * mode on, so the next window resize or paper change refits instead of leaving
   * the sheet at whatever scale the previous fit happened to pick.
   */
  fitZoom(zoom) {
    set({ zoom: clampZoom(zoom), fitToScreen: true });
  },

  zoomBy(factor) {
    get().setZoom(get().zoom * factor);
  },

  setPan(pan) {
    set({ pan, fitToScreen: false });
  },

  setViewport(viewport) {
    set((state) => ({ viewport: { ...state.viewport, ...viewport } }));
  },

  setPreviewMode(previewMode) {
    set({ previewMode });
  },

  setActiveGroup(activeGroupId) {
    set({ activeGroupId });
  },

  /** @param {{stage:string,progress?:number,indeterminate?:boolean}|null} busy */
  setBusy(busy) {
    set({ busy });
  },
}));
