import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_EXPORT_DPI, DEFAULT_GUIDES, DEFAULT_UNIT, EXPORT_DPI_OPTIONS } from '@photoprint/shared';

/**
 * Preferences that survive a project: units, guide visibility, export defaults.
 * Persisted to localStorage because none of it is document state.
 *
 * @module store/useSettingsStore
 */

export const useSettingsStore = create(
  persist(
    (set) => ({
      unit: DEFAULT_UNIT,
      dpi: DEFAULT_EXPORT_DPI,
      guides: { ...DEFAULT_GUIDES },
      exportOptions: {
        cropMarks: false,
        printGuide: true,
        calibration: true,
        forceFormat: null,
        jpegQuality: 0.95,
      },
      sidebarWidth: 268,
      showWelcome: true,

      setUnit(unit) {
        set({ unit });
      },

      setDpi(dpi) {
        if (!EXPORT_DPI_OPTIONS.includes(dpi)) return;
        set({ dpi });
      },

      setGuide(key, value) {
        set((state) => ({ guides: { ...state.guides, [key]: value } }));
      },

      setExportOption(key, value) {
        set((state) => ({ exportOptions: { ...state.exportOptions, [key]: value } }));
      },

      setSidebarWidth(width) {
        set({ sidebarWidth: Math.max(200, Math.min(420, width)) });
      },

      dismissWelcome() {
        set({ showWelcome: false });
      },
    }),
    {
      name: 'photoprint.settings',
      partialize: (state) => ({
        unit: state.unit,
        dpi: state.dpi,
        guides: state.guides,
        exportOptions: state.exportOptions,
        sidebarWidth: state.sidebarWidth,
        showWelcome: state.showWelcome,
      }),
    },
  ),
);
