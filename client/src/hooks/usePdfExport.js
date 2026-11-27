import { useCallback, useState } from 'react';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { useProjectStore } from '../store/useProjectStore.js';
import { useEditorStore } from '../store/useEditorStore.js';
import { useToastStore } from '../store/useToastStore.js';
import { computeProjectLayout } from '../features/auto-layout/services/layoutService.js';
import { exportFileName, exportPdf, exportSheetImage } from '../features/pdf-export/services/pdfExportService.js';
import { EXPORT_TARGETS } from '../config/exportConfig.js';
import { downloadBytes } from '../utils/download.js';
import { formatBytes } from '../utils/imageMetadata.js';
import { toPhotoPrintError } from '../utils/errors.js';

/**
 * Export orchestration: collect settings, run the engine off the main document,
 * report progress, hand the file to the browser.
 *
 * Validation errors block the export; warnings only inform, because a user may
 * knowingly print a lower-resolution source.
 *
 * @module features/pdf-export/hooks/usePdfExport
 */
export function usePdfExport() {
  const [state, setState] = useState({ running: false, result: null, error: null });
  const settings = useSettingsStore();
  const setBusy = useEditorStore((store) => store.setBusy);
  const push = useToastStore((store) => store.push);

  const run = useCallback(
    async ({ target = EXPORT_TARGETS.pdf, options = {}, pageIndex = 0 } = {}) => {
      const project = useProjectStore.getState().getDocument();
      const layout = computeProjectLayout(project);
      const errors = layout.issues.filter((issue) => issue.severity === 'error');

      if (!layout.placements.length || errors.length) {
        const message = errors[0]?.message ?? 'No photos are placed on the sheet yet.';
        setState({ running: false, result: null, error: message });
        push({ kind: 'error', message: 'Export blocked', detail: message });
        return null;
      }

      const merged = {
        dpi: project.dpi ?? settings.dpi,
        jpegQuality: settings.exportOptions.jpegQuality,
        forceFormat: settings.exportOptions.forceFormat,
        cropMarks: settings.exportOptions.cropMarks,
        printGuide: settings.exportOptions.printGuide,
        calibration: settings.exportOptions.calibration,
        vectorText: true,
        ...options,
      };

      setState({ running: true, result: null, error: null });
      setBusy({ stage: 'Rendering photos at full resolution', progress: 0 });

      try {
        if (target === EXPORT_TARGETS.png) {
          const image = await exportSheetImage({ project, layout, options: merged, pageIndex });
          downloadBytes(image.blob, exportFileName(project.name, `-p${pageIndex + 1}`, 'png'), 'image/png');
          const result = { pages: 1, bytes: image.bytes.byteLength, widthPx: image.widthPx, heightPx: image.heightPx };
          setState({ running: false, result, error: null });
          setBusy(null);
          push({
            kind: 'success',
            message: `PNG exported · ${image.widthPx} x ${image.heightPx} px`,
            detail: `${formatBytes(image.bytes.byteLength)} at ${merged.dpi} DPI`,
          });
          return result;
        }

        const pdf = await exportPdf({
          project,
          layout,
          options: merged,
          onProgress: ({ progress, stage }) => {
            setBusy({ stage, progress });
            setState((previous) => ({ ...previous, running: true, result: { ...previous.result, progress } }));
          },
        });

        downloadBytes(pdf.bytes, exportFileName(project.name, '-sheet', 'pdf'), 'application/pdf');
        setBusy(null);
        setState({ running: false, result: { ...pdf, bytes: pdf.bytes.byteLength }, error: null });

        const blocking = pdf.issues.filter((issue) => issue.severity === 'error');
        push({
          kind: blocking.length ? 'warning' : 'success',
          message: `PDF exported · ${pdf.report.pageCount} page(s) · ${pdf.report.images.length} photo(s)`,
          detail: blocking.length
            ? blocking.map((issue) => issue.message).join(' ')
            : `${formatBytes(pdf.bytes.byteLength)} · page ${Math.round(pdf.report.pageWidthMm * 10) / 10} x ${
                Math.round(pdf.report.pageHeightMm * 10) / 10
              } mm verified`,
        });

        return pdf;
      } catch (error) {
        const friendly = toPhotoPrintError(error);
        setBusy(null);
        setState({ running: false, result: null, error: friendly.userMessage });
        push({ kind: 'error', message: friendly.userMessage, detail: friendly.detail });
        return null;
      }
    },
    [push, setBusy, settings.dpi, settings.exportOptions],
  );

  const reset = useCallback(() => setState({ running: false, result: null, error: null }), []);

  return { ...state, run, reset };
}
