import { useMemo, useState } from 'react';
import { FileDown, FileImage, TriangleAlert } from 'lucide-react';
import { Button, Divider, Modal, PropertyField, Slider } from '../../../components/ui/index.js';
import { DPI_OPTIONS, EXPORT_TARGETS, PRINTER_ACCURACY_NOTE, PRINT_ACCURACY_WARNING } from '../../../config/exportConfig.js';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { assessResolution, mmToPixels, mmToPoints, round } from '../../../engines/measurement/index.js';
import { cn } from '../../../utils/cn.js';

/**
 * Export dialog: the choices that decide what the printer receives, plus the
 * warnings that tell the user whether those choices are safe.
 *
 * Nothing here re-renders the canvas. The dialog hands options to the export
 * service, which rebuilds every raster at the requested density.
 *
 * @module features/pdf-export/components/ExportDialog
 */
export function ExportDialog({ open, onClose, layout, summary, running, progress, stage, result, error, onExport }) {
  const settings = useSettingsStore();
  const dpi = useProjectStore((state) => state.dpi);
  const groups = useProjectStore((state) => state.groups);
  const assets = useProjectStore((state) => state.assets);
  const [target, setTarget] = useState(EXPORT_TARGETS.pdf);
  const [pageIndex, setPageIndex] = useState(0);

  const photo = groups[0];
  const options = useMemo(
    () => ({
      dpi,
      jpegQuality: settings.exportOptions.jpegQuality,
      forceFormat: settings.exportOptions.forceFormat,
      cropMarks: settings.exportOptions.cropMarks,
      printGuide: settings.exportOptions.printGuide,
      calibration: settings.exportOptions.calibration,
    }),
    [dpi, settings.exportOptions],
  );

  /** Resolution verdicts for the photos actually placed. */
  const report = summariseResolution(layout, assets, options.dpi);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export the sheet"
      description={`${summary.placedCount} photo(s) on ${summary.pageCount} page(s) at ${round(layout.page.widthMm, 1)} x ${round(layout.page.heightMm, 1)} mm`}
      size="large"
      footer={
        <>
          <Button size="small" onClick={onClose}>
            Close
          </Button>
          <Button
            size="small"
            variant="primary"
            icon={target === EXPORT_TARGETS.pdf ? FileDown : FileImage}
            loading={running}
            disabled={!summary.placedCount || summary.errors.length > 0}
            onClick={() =>
              onExport?.({
                target,
                pageIndex,
                options: {
                  dpi: options.dpi,
                  jpegQuality: options.jpegQuality,
                  forceFormat: options.forceFormat,
                  cropMarks: options.cropMarks,
                  printGuide: options.printGuide,
                  calibration: options.calibration,
                },
              })
            }
          >
            {target === EXPORT_TARGETS.pdf ? 'Export PDF' : 'Export PNG'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {summary.errors.length ? (
          <Notice tone="danger">
            {summary.errors.length} layout problem must be fixed before exporting: {summary.errors[0].message}
          </Notice>
        ) : null}

        <PropertyField
          type="tabs"
          label="Format"
          size="small"
          value={target}
          options={[
            { value: EXPORT_TARGETS.pdf, label: 'Print-ready PDF', tooltip: 'Exact page size in millimetres, vector text and borders.' },
            { value: EXPORT_TARGETS.png, label: 'PNG of one page', tooltip: 'A flat image at export density — fine for proofing, not for printing.' },
          ]}
          onChange={setTarget}
        />

        <PropertyField
          type="tabs"
          label="Resolution"
          size="small"
          value={options.dpi}
          options={DPI_OPTIONS.map((entry) => ({
            value: entry.value,
            label: entry.label,
            tooltip:
              photo && entry.value === options.dpi
                ? `${photo.name} prints ${mmToPixels(photo.widthMm, entry.value)} x ${mmToPixels(photo.heightMm, entry.value)} px per copy`
                : `${entry.label} target`,
          }))}
          onChange={(next) => useProjectStore.getState().setDpi(next)}
          hint={
            photo
              ? `A ${round(photo.widthMm, 1)} x ${round(photo.heightMm, 1)} mm photo becomes ${mmToPixels(photo.widthMm, options.dpi)} x ${mmToPixels(photo.heightMm, options.dpi)} px per copy.`
              : '300 DPI is the print standard; 600 only helps if the originals really carry that much detail.'
          }
        />

        <PropertyField
          type="tabs"
          label="Photo encoding"
          size="small"
          value={options.forceFormat ?? 'auto'}
          options={[
            { value: 'auto', label: 'Auto', tooltip: 'PNG when a photo has transparency, high-quality JPEG otherwise. Never a blanket lossy conversion.' },
            { value: 'png', label: 'Always PNG', tooltip: 'Larger file, every photo lossless.' },
            { value: 'jpeg', label: 'Always JPEG', tooltip: 'Smallest file; transparency is flattened onto the page colour.' },
          ]}
          onChange={(value) => settings.setExportOption('forceFormat', value === 'auto' ? null : value)}
        />
        {options.forceFormat !== 'png' ? (
          <Slider
            label="JPEG quality"
            value={Math.round(options.jpegQuality * 100)}
            min={60}
            max={100}
            step={1}
            unit="%"
            defaultValue={95}
            onChange={(value) => settings.setExportOption('jpegQuality', value / 100)}
            onCommit={(value) => settings.setExportOption('jpegQuality', value / 100)}
            onReset={() => settings.setExportOption('jpegQuality', 0.95)}
          />
        ) : null}

        {target === EXPORT_TARGETS.png && summary.pageCount > 1 ? (
          <PropertyField
            type="tabs"
            label="Page"
            size="small"
            value={Math.min(pageIndex, summary.pageCount - 1)}
            options={layout.pages.map((page, index) => ({ value: index, label: `Page ${index + 1}`, tooltip: `${page.placements.length} photos` }))}
            onChange={setPageIndex}
          />
        ) : null}

        <Divider label="Print aids" />
        <div className="flex flex-col gap-2">
          <PropertyField
            type="checkbox"
            label="Crop marks at sheet corners"
            checked={options.cropMarks}
            onChange={(cropMarks) => settings.setExportOption('cropMarks', cropMarks)}
            description="Vector marks outside the photo areas, for trimming A4 sheets."
          />
          <PropertyField
            type="checkbox"
            label="Add the calibration page"
            checked={options.calibration}
            onChange={(calibration) => settings.setExportOption('calibration', calibration)}
            description="A ruled 50 mm line and an outlined 35 x 45 mm frame to measure after printing."
          />
          <PropertyField
            type="checkbox"
            label="Write the print instructions on that page"
            checked={options.printGuide}
            onChange={(printGuide) => settings.setExportOption('printGuide', printGuide)}
            description={PRINT_ACCURACY_WARNING}
          />
        </div>

        <Divider label="What the printer receives" />
        <ul className="flex flex-col gap-1 text-2xs">
          <Row
            label="Page size"
            value={`${round(layout.page.widthMm, 3)} x ${round(layout.page.heightMm, 3)} mm = ${round(mmToPoints(layout.page.widthMm), 3)} x ${round(mmToPoints(layout.page.heightMm), 3)} pt`}
          />
          <Row label="Photos embedded" value={`${report.images} at ${options.dpi} DPI target`} />
          <Row label="Vector text lines" value={report.texts ? String(report.texts) : 'none'} />
          <Row label="Unplaced copies" value={summary.requestedCount - summary.placedCount > 0 ? `${summary.requestedCount - summary.placedCount} — add pages or reduce size` : 'none, everything fits'} />
          {report.upscaling.length ? (
            <li className="mt-1 rounded-control border border-warning/50 bg-warning/10 p-2 text-warning">
              <p className="font-medium">{report.upscaling.length} photo(s) would be enlarged beyond their source detail:</p>
              <p className="mt-0.5 leading-4">{report.upscaling.slice(0, 4).join('; ')}</p>
              <p className="mt-1 leading-4 text-ink-muted">
                Exporting anyway is allowed, but resampling cannot invent detail — the print will look soft. Use a larger
                original or reduce the printed size.
              </p>
            </li>
          ) : (
            <li className="text-success">Every placed photo has at least the pixels needed at this size and density.</li>
          )}
          {report.low.length ? (
            <li className="mt-1 text-2xs leading-4 text-warning">
              Below the 200 DPI practical minimum: {report.low.slice(0, 4).join('; ')}
            </li>
          ) : null}
        </ul>

        {running ? (
          <Notice tone="info">
            {stage ?? 'Working'} — {Math.round((progress ?? 0) * 100)}%
          </Notice>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {result && !running ? (
          <Notice tone="success">
            <div className="flex flex-col gap-0.5">
              {result.summary?.map((line) => (
                <span key={line}>{line}</span>
              ))}
              <span>
                Verified page box: {round(result.report?.pageWidthMm ?? 0, 2)} x {round(result.report?.pageHeightMm ?? 0, 2)} mm
              </span>
            </div>
          </Notice>
        ) : null}

        <Divider />
        <p className="text-2xs leading-4 text-ink-muted">
          <span className="font-semibold text-ink">{PRINT_ACCURACY_WARNING}</span> {PRINTER_ACCURACY_NOTE}
        </p>
      </div>
    </Modal>
  );
}

function Row({ label, value }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-line/60 pb-0.5">
      <span className="text-ink-faint">{label}</span>
      <span className="tabular text-right text-ink">{value}</span>
    </li>
  );
}

function Notice({ tone = 'info', children }) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 rounded-control border p-2 text-2xs leading-4',
        tone === 'danger' && 'border-danger/50 bg-danger/10 text-danger',
        tone === 'warning' && 'border-warning/50 bg-warning/10 text-warning',
        tone === 'success' && 'border-success/50 bg-success/10 text-success',
        tone === 'info' && 'border-line bg-surface-muted text-ink-muted',
      )}
    >
      {tone === 'danger' || tone === 'warning' ? <TriangleAlert size={14} className="mt-px shrink-0" /> : null}
      <span>{children}</span>
    </p>
  );
}

/**
 * Asks the measurement engine what each placed photo's crop can really support at
 * the chosen density, so the dialog can warn about enlargement before it happens
 * rather than after the print comes out soft.
 */
function summariseResolution(layout, assets, dpi) {
  let images = 0;
  let texts = 0;
  const upscaling = [];
  const low = [];

  for (const placement of layout.placements) {
    images += 1;
    texts += placement.texts?.length ?? 0;

    const asset = assets[placement.assetId];
    if (!asset) {
      low.push(`${placement.name}: original not loaded`);
      continue;
    }

    const rotated = (placement.crop?.rotationDeg ?? 0) % 180 !== 0;
    const sourcePixels = (placement.crop?.width ?? 1) * (rotated ? asset.heightPx : asset.widthPx);
    const verdict = assessResolution(sourcePixels, placement.widthMm, dpi);

    if (verdict.level === 'error') {
      upscaling.push(`${placement.name} would print ${round(verdict.upscale, 2)}x larger than its ${Math.round(sourcePixels)} px of detail`);
    } else if (verdict.dpi < 200) {
      low.push(`${placement.name}: ${round(verdict.dpi)} DPI`);
    }
  }

  return { images, texts, upscaling, low };
}
