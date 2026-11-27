import { BORDER_MODE, BORDER_MODE_OPTIONS, BORDER_STYLE_OPTIONS, MEASUREMENT_LIMITS, PHOTO_PRESETS } from '@photoprint/shared';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { useEditorStore } from '../../../store/useEditorStore.js';
import { DimensionField } from '../../../components/common/DimensionField.jsx';
import { ColorPicker, Divider, NumberInput, PropertyField } from '../../../components/ui/index.js';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { aspectRatioLabel, photoFootprintMm, round } from '../../../engines/measurement/index.js';
import { formatLength } from '../../../engines/measurement/index.js';
import { Layers } from 'lucide-react';

/**
 * One person's group: print size, copy count and border.
 *
 * Border lives here rather than on the asset because it changes the area the
 * layout engine must reserve — and every copy of a person must be identical.
 *
 * @module features/photo-groups/components/GroupPanel
 */
export function GroupPanel({ group, layout }) {
  const store = useProjectStore.getState();
  const unit = useSettingsStore((state) => state.unit);
  const dpi = useProjectStore((state) => state.dpi);
  const assets = useProjectStore((state) => state.assets);

  if (!group) {
    return (
      <EmptyState
        icon={Layers}
        title="No group selected"
        description="Pick a photo group on the left, or add one. A group is one person's photographs with one print size."
      />
    );
  }

  const border = group.border ?? { mode: BORDER_MODE.NONE, thicknessMm: 0 };
  const footprint = photoFootprintMm(group.widthMm, group.heightMm, border);
  const placed = layout?.placements.filter((placement) => placement.groupId === group.id) ?? [];

  return (
    <div className="flex flex-col gap-3">
      <PropertyField type="text" label="Group name" value={group.name} onChange={(event) => store.updateGroup(group.id, { name: event.target.value }, { history: false })} />

      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="Copies"
          value={group.quantity}
          min={1}
          max={200}
          step={1}
          precision={0}
          onChange={(value) => store.updateGroup(group.id, { quantity: value }, { history: false })}
          onCommit={() => store.updateGroup(group.id, { quantity: group.quantity })}
        />
        <PropertyField
          type="select"
          label="Size preset"
          placeholder="Choose size"
          value=""
          options={PHOTO_PRESETS.map((preset) => ({ value: preset.id, label: `${preset.label} ${preset.widthMm}x${preset.heightMm}` }))}
          onChange={(presetId) => {
            const preset = PHOTO_PRESETS.find((entry) => entry.id === presetId);
            if (preset) store.updateGroup(group.id, { widthMm: preset.widthMm, heightMm: preset.heightMm });
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <DimensionField
          label="Photo width"
          valueMm={group.widthMm}
          onChangeMm={(widthMm) => store.updateGroup(group.id, { widthMm })}
          unit={unit}
          dpi={dpi}
          limits={MEASUREMENT_LIMITS.photo}
        />
        <DimensionField
          label="Photo height"
          valueMm={group.heightMm}
          onChangeMm={(heightMm) => store.updateGroup(group.id, { heightMm })}
          unit={unit}
          dpi={dpi}
          limits={MEASUREMENT_LIMITS.photo}
        />
      </div>

      <p className="text-2xs text-ink-muted">
        Ratio {aspectRatioLabel(group.widthMm, group.heightMm)} · sheet area used per copy{' '}
        {round(footprint.widthMm, 2)} x {round(footprint.heightMm, 2)} mm
        {footprint.outerInsetMm > 0 ? ' (border included)' : ''}
      </p>

      <Divider label="Border" />
      <PropertyField
        type="tabs"
        value={border.mode}
        size="small"
        onChange={(mode) => store.setGroupBorder(group.id, { mode })}
        options={BORDER_MODE_OPTIONS.map((option) => ({ value: option.value, label: option.label.replace(' border', '').replace('No border', 'None') }))}
        hint={
          border.mode === BORDER_MODE.OUTSIDE
            ? 'Outside grows each copy by the thickness on all sides, so fewer photos fit.'
            : border.mode === BORDER_MODE.CENTER
              ? 'Centred on the photo edge: half the thickness sits outside, so the footprint grows by half.'
              : 'The declared photo size stays exactly as set.'
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <DimensionField
          label="Thickness"
          valueMm={border.thicknessMm ?? 0}
          onChangeMm={(thicknessMm) => store.setGroupBorder(group.id, { thicknessMm })}
          unit={unit}
          dpi={dpi}
          limits={MEASUREMENT_LIMITS.border}
          disabled={border.mode === BORDER_MODE.NONE}
        />
        <PropertyField
          type="select"
          label="Style"
          value={border.style ?? 'solid'}
          options={BORDER_STYLE_OPTIONS}
          onChange={(style) => store.setGroupBorder(group.id, { style })}
          disabled={border.mode === BORDER_MODE.NONE}
        />
      </div>
      <div className="grid grid-cols-2 items-end gap-2">
        <ColorPicker
          label="Border colour"
          value={border.color ?? '#000000'}
          onChange={(color) => store.setGroupBorder(group.id, { color })}
          disabled={border.mode === BORDER_MODE.NONE}
        />
        <PropertyField
          type="slider"
          label="Opacity"
          value={Math.round((border.opacity ?? 1) * 100)}
          min={0}
          max={100}
          unit="%"
          defaultValue={100}
          disabled={border.mode === BORDER_MODE.NONE}
          onChange={(value) => store.setGroupBorder(group.id, { opacity: value / 100 }, { history: false })}
          onCommit={(value) => store.setGroupBorder(group.id, { opacity: value / 100 })}
        />
      </div>

      <Divider label={`Source photos · ${group.assetIds.length}`} />
      {!group.assetIds.length ? (
        <p className="text-2xs text-ink-faint">
          No photo assigned. Upload a file or pick one from the library — copies cycle through the photos in this group.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {group.assetIds.map((assetId, index) => (
            <li key={assetId} className="flex items-center gap-2 rounded-control border border-line bg-surface-muted px-2 py-1">
              <span className="tabular w-4 text-2xs text-ink-faint">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-2xs text-ink">{assets[assetId]?.name ?? 'missing asset'}</span>
              <span className="tabular text-2xs text-ink-faint">
                {assets[assetId] ? `${assets[assetId].widthPx}x${assets[assetId].heightPx}` : '—'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {placed.length < group.quantity ? (
        <p className="text-2xs text-warning">
          Only {placed.length} of {group.quantity} copies fit the current sheet. Reduce copies, size or margins.
        </p>
      ) : null}

      {group.overrides?.length ? (
        <button
          type="button"
          onClick={() => {
            store.clearGroupOverrides(group.id);
            useEditorStore.getState().setActiveGroup(group.id);
          }}
          className="text-2xs text-accent hover:underline"
        >
          Reset {group.overrides.length} manually placed photo{group.overrides.length === 1 ? '' : 's'} to automatic layout
        </button>
      ) : null}

      <p className="text-2xs text-ink-faint">
        Placed from {formatLength(footprint.widthMm, unit, { decimals: 1 })} x {formatLength(footprint.heightMm, unit, { decimals: 1 })} per copy at the
        sheet spacing you set.
      </p>
    </div>
  );
}
