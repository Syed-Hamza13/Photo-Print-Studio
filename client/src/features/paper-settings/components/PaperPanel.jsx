import {
  ALIGNMENT,
  EXPORT_DPI_OPTIONS,
  MEASUREMENT_LIMITS,
  ORIENTATION,
  PAPER_PRESETS,
  VALIGN,
  validatePaperConfig,
} from '@photoprint/shared';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { DimensionField } from '../../../components/common/DimensionField.jsx';
import { ColorPicker, Divider, NumberInput, PropertyField, Toggle } from '../../../components/ui/index.js';
import { IssueList } from '../../../components/feedback/IssueList.jsx';
import { DPI_OPTIONS } from '../../../config/exportConfig.js';
import { fromMillimetres, gridCapacity, mmToPixels, mmToPoints, round, toMillimetres, formatLength } from '../../../engines/measurement/index.js';

/**
 * Paper and document settings: physical sheet, margins, spacing, alignment,
 * background, export density and guide visibility.
 *
 * The PDF point size is shown because it is the number that actually decides
 * whether a print shop gets an A4 — and it is derived, never typed.
 *
 * @module features/paper-settings/components/PaperPanel
 */
export function PaperPanel({ layout }) {
  const paper = useProjectStore((state) => state.paper);
  const dpi = useProjectStore((state) => state.dpi);
  const groups = useProjectStore((state) => state.groups);
  const store = useProjectStore.getState();
  const unit = useSettingsStore((state) => state.unit);
  const guides = useSettingsStore((state) => state.guides);
  const setGuide = useSettingsStore((state) => state.setGuide);

  const paperCheck = validatePaperConfig(paper);

  return (
    <div className="flex flex-col gap-3">
      <PropertyField
        type="select"
        label="Paper preset"
        value={paper.presetId}
        options={PAPER_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))}
        onChange={store.applyPaperPreset}
      />

      <div className="grid grid-cols-2 gap-2">
        <DimensionField
          label="Width"
          valueMm={paper.widthMm}
          onChangeMm={(valueMm) => store.setPaper({ widthMm: valueMm, presetId: 'custom' })}
          unit={unit}
          dpi={dpi}
          limits={MEASUREMENT_LIMITS.paper}
        />
        <DimensionField
          label="Height"
          valueMm={paper.heightMm}
          onChangeMm={(valueMm) => store.setPaper({ heightMm: valueMm, presetId: 'custom' })}
          unit={unit}
          dpi={dpi}
          limits={MEASUREMENT_LIMITS.paper}
        />
      </div>

      <div className="rounded-control border border-line bg-surface-muted px-2 py-1.5">
        <p className="text-2xs text-ink-muted">
          Page box for the PDF:{' '}
          <span className="tabular font-medium text-ink">
            {round(mmToPoints(paper.widthMm), 3)} x {round(mmToPoints(paper.heightMm), 3)} pt
          </span>
        </p>
        <p className="mt-0.5 text-2xs text-ink-faint">1 inch = 25.4 mm and 1 pt = 1/72 inch, so mm x 72 / 25.4 is exact.</p>
      </div>

      <CapacityNote layout={layout} groups={groups} paper={paper} unit={unit} />

      <PropertyField
        type="tabs"
        label="Orientation"
        value={paper.orientation}
        onChange={store.setOrientation}
        options={[
          { value: ORIENTATION.PORTRAIT, label: 'Portrait' },
          { value: ORIENTATION.LANDSCAPE, label: 'Landscape' },
        ]}
      />

      <Divider label="Margins (mm)" />
      <div className="grid grid-cols-2 gap-2">
        {['top', 'right', 'bottom', 'left'].map((axis) => (
          <NumberInput
            key={axis}
            label={axis}
            unit={unit}
            step={0.5}
            min={MEASUREMENT_LIMITS.margin.minMm}
            max={MEASUREMENT_LIMITS.margin.maxMm}
            value={round(convert(paper.marginsMm[axis], unit, dpi), 3)}
            onChange={(value) => store.setMargin(axis, back(value, unit, dpi))}
          />
        ))}
      </div>

      <Divider label="Spacing between photos" />
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="Horizontal"
          unit={unit}
          step={0.5}
          min={MEASUREMENT_LIMITS.spacing.minMm}
          max={MEASUREMENT_LIMITS.spacing.maxMm}
          value={round(convert(paper.spacingMm.horizontal, unit, dpi), 3)}
          onChange={(value) => store.setSpacing('horizontal', back(value, unit, dpi))}
        />
        <NumberInput
          label="Vertical"
          unit={unit}
          step={0.5}
          min={MEASUREMENT_LIMITS.spacing.minMm}
          max={MEASUREMENT_LIMITS.spacing.maxMm}
          value={round(convert(paper.spacingMm.vertical, unit, dpi), 3)}
          onChange={(value) => store.setSpacing('vertical', back(value, unit, dpi))}
        />
      </div>

      <Divider label="Placement on sheet" />
      <div className="grid grid-cols-2 gap-2">
        <PropertyField
          type="tabs"
          label="Horizontal"
          size="small"
          value={paper.alignment.horizontal}
          onChange={(value) => store.setAlignment('horizontal', value)}
          options={[
            { value: ALIGNMENT.LEFT, label: 'Left' },
            { value: ALIGNMENT.CENTER, label: 'Center' },
            { value: ALIGNMENT.RIGHT, label: 'Right' },
          ]}
        />
        <PropertyField
          type="tabs"
          label="Vertical"
          size="small"
          value={paper.alignment.vertical}
          onChange={(value) => store.setAlignment('vertical', value)}
          options={[
            { value: VALIGN.TOP, label: 'Top' },
            { value: VALIGN.MIDDLE, label: 'Middle' },
            { value: VALIGN.BOTTOM, label: 'Bottom' },
          ]}
        />
      </div>

      <ColorPicker label="Page background" value={paper.backgroundColor} onChange={store.setPaperBackground} />

      <Divider label="Export density" />
      <PropertyField
        type="tabs"
        value={dpi}
        onChange={store.setDpi}
        options={DPI_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        hint={
          EXPORT_DPI_OPTIONS.includes(dpi)
            ? `A 35 x 45 mm photo becomes ${mmToPixels(35, dpi)} x ${mmToPixels(45, dpi)} px.`
            : 'Choose 300 or 600 DPI.'
        }
      />

      <Divider label="Guides" />
      <div className="flex flex-col gap-1.5">
        <Toggle label="Rulers" checked={guides.showRulers} onChange={(value) => setGuide('showRulers', value)} />
        <Toggle label="Grid" checked={guides.showGrid} onChange={(value) => setGuide('showGrid', value)} />
        <Toggle label="Snap dragged photos to grid" checked={guides.snapToGrid} onChange={(value) => setGuide('snapToGrid', value)} />
        <Toggle label="Safe print area" checked={guides.showSafeArea} onChange={(value) => setGuide('showSafeArea', value)} />
        <Toggle label="Centre guides" checked={guides.showCenterGuides} onChange={(value) => setGuide('showCenterGuides', value)} />
        <NumberInput
          label="Grid step"
          unit={unit}
          min={1}
          max={50}
          step={1}
          value={round(convert(guides.gridMm, unit, dpi), 3)}
          onChange={(value) => setGuide('gridMm', back(value, unit, dpi))}
        />
      </div>

      {!paperCheck.valid ? <p className="text-2xs text-danger">{paperCheck.message}</p> : null}
      <IssueList issues={layout?.issues ?? []} emptyLabel="Sheet is valid. Photos fit inside the printable area." />
    </div>
  );
}

/** Display conversion for a millimetre value in the active unit. */
function convert(mm, unit, dpi) {
  return fromMillimetres(mm, unit, { dpi });
}

function back(value, unit, dpi) {
  return toMillimetres(value, unit, { dpi });
}

/**
 * How many copies of each group actually fit on one sheet at the current
 * margins and spacing, and exactly how much space one more column or row needs.
 *
 * The cell size comes back off the placements the engine just produced, so this
 * readout cannot drift from the layout — including the border, which is part of
 * the space a photo occupies.
 */
function CapacityNote({ layout, groups, paper, unit }) {
  const area = layout?.area;
  if (!area || !groups.length) return null;

  const gapH = paper.spacingMm.horizontal;
  const gapV = paper.spacingMm.vertical;
  const entries = groups.slice(0, 4).map((group) => {
    const placed = layout.placements.find((item) => item.groupId === group.id);
    if (!placed) {
      // No slots means the engine never got to measure this group. Say which
      // reason applies instead of blaming the sheet size.
      const label =
        group.enabled === false ? 'excluded' : !group.quantity ? 'off' : !group.assetIds.length ? 'no source' : 'too large';
      return { group, label };
    }

    return {
      group,
      cellWidthMm: placed.footprintWidthMm,
      cellHeightMm: placed.footprintHeightMm,
      capacity: gridCapacity(
        area.widthMm,
        area.heightMm,
        placed.footprintWidthMm,
        placed.footprintHeightMm,
        gapH,
        gapV,
      ),
    };
  });

  const primary = entries.find((entry) => entry.capacity) ?? entries[0];
  const spare = spareForOneMore(primary, area, gapH, gapV);
  const mm = (valueMm) => formatLength(valueMm, unit, { decimals: 1 });
  const even =
    paper.marginsMm.left === paper.marginsMm.top &&
    paper.marginsMm.top === paper.marginsMm.right &&
    paper.marginsMm.right === paper.marginsMm.bottom;
  const marginLabel = even
    ? mm(paper.marginsMm.left)
    : `${mm(paper.marginsMm.left)} side and ${mm(paper.marginsMm.top)} top/bottom`;
  const headline = primary.capacity
    ? `At ${marginLabel} margins with ${mm(gapH)} gaps, ${mm(primary.group.widthMm)} x ${mm(primary.group.heightMm)} photos need ${layout.pageCount} page${layout.pageCount === 1 ? '' : 's'} for ${layout.requestedCount} copies.`
    : '';
  const spareLine = spare
    ? ` One more ${spare.axis} needs ${mm(spare.mm)} of extra room: take ${mm(spare.perSide)} off each ${spare.axis === 'column' ? 'side' : 'top and bottom'} margin.`
    : '';

  return (
    <div className="rounded-control border border-line bg-surface-muted px-2 py-1.5">
      <p className="text-2xs font-semibold uppercase tracking-wide text-ink-muted">Fits on one sheet</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {entries.map((entry) => (
          <li key={entry.group.id} className="flex items-baseline gap-1.5 text-2xs">
            <span className="min-w-0 flex-1 truncate text-ink">{entry.group.name}</span>
            <span
              className={
                entry.label === 'too large'
                  ? 'shrink-0 text-danger'
                  : entry.capacity
                    ? 'tabular shrink-0 text-ink'
                    : 'shrink-0 text-ink-faint'
              }
            >
              {entry.capacity ? `${entry.capacity.columns} x ${entry.capacity.rows} = ${entry.capacity.capacity}` : entry.label}
            </span>
          </li>
        ))}
        {groups.length > 4 ? <li className="text-2xs text-ink-faint">+{groups.length - 4} more groups</li> : null}
      </ul>

      {headline ? <p className="mt-1.5 text-2xs leading-4 text-ink-faint">{headline}{spareLine}</p> : null}
    </div>
  );
}

/**
 * Millimetres of printable area still missing for one extra column (width) or row
 * (height). Picks whichever axis is closer, and reports half the amount because
 * each margin contributes half of the printable width.
 */
function spareForOneMore(entry, area, gapH, gapV) {
  if (!entry?.capacity) return null;

  const width = (entry.capacity.columns + 1) * (entry.cellWidthMm + gapH) - gapH - area.widthMm;
  const height = (entry.capacity.rows + 1) * (entry.cellHeightMm + gapV) - gapV - area.heightMm;
  const candidates = [
    { axis: 'column', mm: width },
    { axis: 'row', mm: height },
  ].filter((candidate) => candidate.mm > 0.05);

  if (!candidates.length) return null;

  const closest = candidates.reduce((best, candidate) => (candidate.mm < best.mm ? candidate : best));

  return { ...closest, perSide: closest.mm / 2 };
}
