import { AlertTriangle, Check, Database } from 'lucide-react';
import { useEditorStore, BASE_PIXELS_PER_MM } from '../../store/useEditorStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useSelectionStore } from '../../store/useSelectionStore.js';
import { useSettingsStore } from '../../store/useSettingsStore.js';
import { formatLength, round } from '../../engines/measurement/index.js';
import { cn } from '../../utils/cn.js';

/**
 * Bottom status strip: the numbers that matter while laying out a sheet, all of
 * them physical. Nothing here is measured off the canvas.
 *
 * @module components/layout/StatusBar
 */
export function StatusBar({ layout, summary, savedAt }) {
  const zoom = useEditorStore((state) => state.zoom);
  const unit = useSettingsStore((state) => state.unit);
  const dpi = useProjectStore((state) => state.dpi);
  const groups = useProjectStore((state) => state.groups);
  const selection = useSelectionStore();

  const placed = layout.placements;
  const selected =
    selection.kind === 'photo' || selection.kind === 'text'
      ? layout.placements.find(
          (placement) =>
            (selection.slotIndex != null && placement.groupId === selection.groupId && placement.slotIndex === selection.slotIndex) ||
            (selection.slotIndex == null && placement.assetId === selection.assetId),
        )
      : null;
  const weakest = placed.reduce((lowest, placement) => {
    if (!placement.effectiveDpi) return lowest;
    return !lowest || placement.effectiveDpi < lowest ? placement.effectiveDpi : lowest;
  }, null);

  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 overflow-hidden border-t border-line bg-surface px-3 text-2xs text-ink-muted">
      <Readout label="zoom" value={`${Math.round(zoom * 100)}%`} title={`Screen scale only — ${Math.round(zoom * BASE_PIXELS_PER_MM * 25.4)} dpi on screen`} />
      <Readout label="sheet" value={`${formatLength(layout.page.widthMm, unit)} x ${formatLength(layout.page.heightMm, unit)}`} />
      <Readout label="print at" value={`${dpi} dpi`} />
      <Readout
        label="photos"
        value={`${summary.placedCount}/${summary.requestedCount}`}
        title={groups.map((group) => `${group.name}: ${group.quantity}`).join(' · ') || 'no groups'}
      />
      {layout.pageCount > 1 ? <Readout label="pages" value={String(summary.pageCount)} /> : null}
      <Readout
        label="free area"
        value={`${round(summary.freeAreaMm2 / 100, 1)} cm²`}
        title={
          summary.pageCount > 1
            ? `Space left on the fullest of ${summary.pageCount} sheet pages`
            : 'Printable area not covered by a photo or its border'
        }
      />
      {weakest ? (
        <Readout
          label="lowest source dpi"
          value={`${round(weakest)}`}
          tone={weakest < 200 ? 'danger' : weakest < 300 ? 'warning' : 'success'}
          title="Resolution of the weakest placed photo at the current print size"
        />
      ) : null}
      {selected ? (
        <Readout
          label="selected"
          value={`${formatLength(selected.widthMm, unit)} x ${formatLength(selected.heightMm, unit)} at ${formatLength(selected.xMm, unit)}, ${formatLength(selected.yMm, unit)}`}
        />
      ) : null}

      <span className="ml-auto flex items-center gap-1.5 whitespace-nowrap">
        {summary.errors.length ? (
          <span className="flex items-center gap-1 text-danger">
            <AlertTriangle size={12} /> {summary.errors.length} layout problem{summary.errors.length === 1 ? '' : 's'}
          </span>
        ) : placed.length ? (
          <span className="flex items-center gap-1 text-success">
            <Check size={12} /> fits the sheet
          </span>
        ) : null}
        <span className="flex items-center gap-1 text-ink-faint">
          <Database size={12} />
          {savedAt ? `saved locally ${new Date(savedAt).toLocaleTimeString()}` : 'not saved yet'}
        </span>
      </span>
    </footer>
  );
}

function Readout({ label, value, title, tone }) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap" title={title}>
      <span className="text-ink-faint">{label}</span>
      <span
        className={cn(
          'tabular',
          tone === 'danger' && 'text-danger',
          tone === 'warning' && 'text-warning',
          tone === 'success' && 'text-success',
          !tone && 'text-ink',
        )}
      >
        {value}
      </span>
    </span>
  );
}
