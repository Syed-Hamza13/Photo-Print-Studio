import { CALIBRATION_REFERENCE_MM, DEFAULT_EXPORT_DPI } from '@photoprint/shared';
import { Crop, Images, MousePointer2, SlidersHorizontal, Square, Type } from 'lucide-react';

/**
 * Editor viewport, tool registry and interaction tuning.
 *
 * Every tool listed here is rendered by the left sidebar and must have a real
 * effect when selected — the toolbar builds itself from this array.
 *
 * @module config/editorConfig
 */

export const TOOL = Object.freeze({
  SELECT: 'select',
  CROP: 'crop',
  TEXT: 'text',
  BORDER: 'border',
  FILTERS: 'filters',
  LAYERS: 'layers',
});

/** @type {{id:string,label:string,icon:import('lucide-react').LucideIcon,shortcut?:string,group:string,description:string}[]} */
export const EDITOR_TOOLS = Object.freeze([
  {
    id: TOOL.SELECT,
    label: 'Select & Arrange',
    icon: MousePointer2,
    shortcut: 'v',
    group: 'tools',
    description: 'Drag photos on the sheet, nudge them, lock positions.',
  },
  {
    id: TOOL.CROP,
    label: 'Crop & Transform',
    icon: Crop,
    shortcut: 'c',
    group: 'tools',
    description: 'Reposition, zoom, rotate and flip the source inside the frame.',
  },
  {
    id: TOOL.FILTERS,
    label: 'Image Adjustments',
    icon: SlidersHorizontal,
    shortcut: 'f',
    group: 'adjust',
    description: 'Brightness, contrast, saturation, exposure, sharpness, warmth, grayscale.',
  },
  {
    id: TOOL.TEXT,
    label: 'Text',
    icon: Type,
    shortcut: 't',
    group: 'mark',
    description: 'Add names, dates or ID numbers as sharp vector text.',
  },
  {
    id: TOOL.BORDER,
    label: 'Border',
    icon: Square,
    shortcut: 'b',
    group: 'mark',
    description: 'Inside, centered or outside border in millimetres.',
  },
  {
    id: TOOL.LAYERS,
    label: 'Photo Library',
    icon: Images,
    shortcut: 'l',
    group: 'library',
    description: 'Uploaded originals, groups and their editing state.',
  },
]);

export const TOOL_IDS = Object.freeze(EDITOR_TOOLS.map((tool) => tool.id));

/** Zoom never changes a physical measurement; it only changes screen scale. */
export const ZOOM_LIMITS = Object.freeze({ min: 0.15, max: 6, step: 0.1 });

export const ZOOM_PRESETS = Object.freeze([0.5, 1, 2, 4]);

/** Screen pixels per millimetre at zoom 1 (≈102 DPI on a 1:1 display). */
export const PIXELS_PER_MM = 4;

/** Arrow-key nudge distances in millimetres (Shift applies the coarse step). */
export const NUDGE_MM = Object.freeze({ fine: 0.1, step: 1, coarse: 5 });

export const HISTORY = Object.freeze({
  label: 'Undo / Redo',
  limit: 60,
});

/** Preview rasterisation is intentionally cheaper than export, never the source. */
export const PREVIEW_DPI = 96;

export const CROP_ASPECT_PRESETS = Object.freeze([
  { id: 'free', label: 'Free', ratio: null },
  { id: 'passport', label: 'Passport 35:45', ratio: 35 / 45 },
  { id: 'square', label: 'Square 1:1', ratio: 1 },
  { id: 'portrait3x4', label: 'Portrait 3:4', ratio: 3 / 4 },
  { id: 'visa', label: 'Visa 51:51', ratio: 1 },
]);

/** Interactive crop stage: the photo is edited at this on-screen size. */
export const CROP_STAGE_MM = Object.freeze({ widthMm: 35, heightMm: 45 });

export const CALIBRATION = Object.freeze({
  referenceMm: CALIBRATION_REFERENCE_MM,
});

export const DEFAULT_EDITOR_DPI = DEFAULT_EXPORT_DPI;
