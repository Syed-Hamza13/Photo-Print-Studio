import { useRef } from 'react';
import { FlipHorizontal2, FlipVertical2, ImageUp, RotateCcw, RotateCw, SquareDashed, Upload } from 'lucide-react';
import {
  ADJUSTMENT_FIELDS,
  ADJUSTMENT_RANGES,
  DEFAULT_ADJUSTMENTS,
  FIT_MODE,
} from '@photoprint/shared';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { useFileUpload } from '../../../hooks/useFileUpload.js';
import { DimensionField } from '../../../components/common/DimensionField.jsx';
import { Divider, PropertyField, Tooltip } from '../../../components/ui/index.js';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { assessResolution, formatLength, round } from '../../../engines/measurement/index.js';
import { cn } from '../../../utils/cn.js';

/**
 * Per-photo editing: crop parameters, transforms and the non-destructive
 * adjustment stack.
 *
 * Nothing here writes pixels back to the original. The stored parameters are
 * replayed by the raster pipeline at export density, which is why a preview
 * change and a printed change are always the same change.
 *
 * @module features/image-editing/components/PhotoPanel
 */
export function PhotoPanel({ group, selection, onOpenCrop, layout }) {
  const store = useProjectStore.getState();
  const assetId = selection?.assetId ?? group?.assetIds?.[0] ?? null;
  const assets = useProjectStore((state) => state.assets);
  const edits = useProjectStore((state) => state.edits);
  const dpi = useProjectStore((state) => state.dpi);
  const unit = useSettingsStore((state) => state.unit);
  const fileInput = useRef(null);
  const { replaceAsset } = useFileUpload();

  if (!group || !assetId) {
    return (
      <EmptyState
        icon={SquareDashed}
        title="No photo selected"
        description="Click a photograph on the sheet, or a source thumbnail in the group list, to edit that person's photo."
      />
    );
  }

  const asset = assets[assetId];
  const params = edits[assetId] ?? { crop: {}, adjustments: { ...DEFAULT_ADJUSTMENTS } };
  const crop = { x: 0, y: 0, width: 1, height: 1, rotationDeg: 0, flipX: false, flipY: false, fit: FIT_MODE.COVER, ...params.crop };
  const adjustments = { ...DEFAULT_ADJUSTMENTS, ...(params.adjustments ?? {}) };
  const placement = layout?.placements.find((entry) => entry.assetId === assetId);
  const widthMm = placement?.widthMm ?? group.widthMm;
  const heightMm = placement?.heightMm ?? group.heightMm;
  const verdict = asset ? assessResolution(crop.width * asset.widthPx, widthMm, dpi) : null;
  const cropped = crop.width < 0.999 || crop.height < 0.999;

  /** Rotation and flips accumulate on the stored parameters, never on a bitmap. */
  function rotate(deltaDeg) {
    const next = ((crop.rotationDeg + deltaDeg) % 360 + 360) % 360;
    store.updateCrop(assetId, { rotationDeg: next });
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) replaceAsset(assetId, file);
          event.target.value = '';
        }}
      />

      <div className="rounded-control border border-line bg-surface-muted p-2">
        <p className="truncate text-2xs font-medium text-ink">{asset?.name ?? 'Missing original'}</p>
        <p className="tabular mt-0.5 text-2xs text-ink-faint">
          {asset ? `${asset.widthPx} x ${asset.heightPx} px source` : 're-upload this photo to continue editing'}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="tabular rounded-[5px] border border-line bg-surface px-1.5 py-0.5 text-2xs text-ink">
            prints {formatLength(widthMm, unit, { decimals: 1 })} x {formatLength(heightMm, unit, { decimals: 1 })}
          </span>
          {verdict ? (
            <span
              className={cn(
                'tabular rounded-[5px] border px-1.5 py-0.5 text-2xs',
                verdict.level === 'ok' && 'border-success/40 text-success',
                verdict.level === 'warning' && 'border-warning/50 text-warning',
                verdict.level === 'error' && 'border-danger/50 text-danger',
              )}
            >
              {round(verdict.dpi)} DPI
            </span>
          ) : null}
          {crop.rotationDeg ? <span className="tabular text-2xs text-ink-faint">{round(crop.rotationDeg, 1)}&deg;</span> : null}
          {crop.flipX || crop.flipY ? <span className="text-2xs text-ink-faint">flipped</span> : null}
        </div>
        {verdict && verdict.level !== 'ok' ? (
          <p className={cn('mt-1.5 text-2xs leading-4', verdict.level === 'error' ? 'text-danger' : 'text-warning')}>
            {verdict.message}
          </p>
        ) : null}
      </div>

      <Divider label="Crop & transform" />

      <div className="flex items-center gap-1.5">
        <Tooltip label="Open the crop window">
          <button
            type="button"
            onClick={() => onOpenCrop?.(group.id, assetId)}
            className="flex h-7 items-center gap-1.5 rounded-control border border-accent/50 bg-accent-soft px-2 text-2xs font-medium text-accent hover:bg-accent hover:text-white"
          >
            <SquareDashed size={13} /> Crop frame
          </button>
        </Tooltip>
        <Tooltip label="Rotate 90° left">
          <button type="button" onClick={() => rotate(-90)} aria-label="Rotate 90 degrees counter-clockwise" className={TOOL_BUTTON_CLASS}>
            <RotateCcw size={14} />
          </button>
        </Tooltip>
        <Tooltip label="Rotate 90° right">
          <button type="button" onClick={() => rotate(90)} aria-label="Rotate 90 degrees clockwise" className={TOOL_BUTTON_CLASS}>
            <RotateCw size={14} />
          </button>
        </Tooltip>
        <Tooltip label="Mirror horizontally">
          <button
            type="button"
            onClick={() => store.updateCrop(assetId, { flipX: !crop.flipX })}
            aria-pressed={crop.flipX}
            aria-label="Flip horizontally"
            className={cn(TOOL_BUTTON_CLASS, crop.flipX && 'border-accent bg-accent-soft text-accent')}
          >
            <FlipHorizontal2 size={14} />
          </button>
        </Tooltip>
        <Tooltip label="Mirror vertically">
          <button
            type="button"
            onClick={() => store.updateCrop(assetId, { flipY: !crop.flipY })}
            aria-pressed={crop.flipY}
            aria-label="Flip vertically"
            className={cn(TOOL_BUTTON_CLASS, crop.flipY && 'border-accent bg-accent-soft text-accent')}
          >
            <FlipVertical2 size={14} />
          </button>
        </Tooltip>
      </div>

      <PropertyField
        type="tabs"
        label="Frame fit"
        size="small"
        value={crop.fit}
        options={[
          { value: FIT_MODE.COVER, label: 'Fill', tooltip: 'Crop to fill the frame — the standard for ID photos.' },
          { value: FIT_MODE.CONTAIN, label: 'Fit', tooltip: 'Keep the whole photo; empty frame shows the page colour.' },
        ]}
        onChange={(fit) => store.updateCrop(assetId, { fit })}
        hint={
          cropped
            ? `Showing the middle ${round(crop.width * 100)}% x ${round(crop.height * 100)}% of the source.`
            : 'Using the whole source.'
        }
      />

      <div className="grid grid-cols-2 gap-2">
        <DimensionField
          label="Crop width"
          valueMm={round(crop.width * widthMm, 3)}
          onChangeMm={(mm) => store.updateCrop(assetId, { width: clampFraction(mm / widthMm) })}
          unit="mm"
          limits={{ minMm: 1, maxMm: round(widthMm, 3) }}
          hint="of printed width"
        />
        <DimensionField
          label="Crop height"
          valueMm={round(crop.height * heightMm, 3)}
          onChangeMm={(mm) => store.updateCrop(assetId, { height: clampFraction(mm / heightMm) })}
          unit="mm"
          limits={{ minMm: 1, maxMm: round(heightMm, 3) }}
          hint="of printed height"
        />
      </div>

      <Divider label="Adjustments" />
      <p className="text-2xs text-ink-faint">
        Applied when the photo is rendered, not baked into the original — the full-resolution file stays untouched.
      </p>

      {ADJUSTMENT_FIELDS.map((field) => (
        <PropertyField
          key={field.key}
          type="slider"
          label={field.label}
          value={adjustments[field.key]}
          min={ADJUSTMENT_RANGES[field.key].min}
          max={ADJUSTMENT_RANGES[field.key].max}
          step={ADJUSTMENT_RANGES[field.key].step}
          defaultValue={DEFAULT_ADJUSTMENTS[field.key]}
          unit={field.key === 'grayscale' || field.key === 'sharpness' ? '%' : ''}
          onChange={(value) => store.updateAdjustments(assetId, { [field.key]: value }, { history: false })}
          onCommit={(value) => store.updateAdjustments(assetId, { [field.key]: value })}
          onReset={() => store.updateAdjustments(assetId, { [field.key]: DEFAULT_ADJUSTMENTS[field.key] })}
        />
      ))}

      <Divider label="Output" />
      <PropertyField
        type="checkbox"
        label="Keep transparent background"
        checked={params.transparentBackground !== false}
        onChange={(transparentBackground) => store.updateEdits(assetId, { transparentBackground })}
        hint={
          asset?.hasAlpha
            ? 'Embedded as PNG so a cut-out edge stays clean. Turn off to flatten onto the page colour.'
            : 'This source has no alpha channel, so this only matters for a cut-out export.'
        }
      />

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <Tooltip label="Swap in a different original file, keeping this person's settings">
          <button type="button" onClick={() => fileInput.current?.click()} className={ACTION_CLASS}>
            <Upload size={13} /> Replace file
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={() => store.resetEdits(assetId)}
          className={cn(ACTION_CLASS, 'ml-auto text-accent')}
        >
          <ImageUp size={13} /> Reset all edits
        </button>
      </div>

      {group.assetIds.length > 1 ? (
        <button
          type="button"
          onClick={() => {
            for (const other of group.assetIds) {
              if (other === assetId) continue;
              store.updateEdits(other, { crop, adjustments, transparentBackground: params.transparentBackground });
            }
          }}
          className="text-2xs text-accent hover:underline"
        >
          Copy these settings to the other {group.assetIds.length - 1} photo{group.assetIds.length - 1 === 1 ? '' : 's'} in {group.name}
        </button>
      ) : null}
    </div>
  );
}

function clampFraction(value) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0.02, Math.min(1, value));
}

const ACTION_CLASS =
  'flex h-7 items-center gap-1.5 rounded-control border border-line px-2 text-2xs text-ink-muted hover:bg-surface-muted hover:text-ink';

const TOOL_BUTTON_CLASS =
  'flex size-7 items-center justify-center rounded-control border border-line text-ink-muted hover:bg-surface-muted hover:text-ink';
