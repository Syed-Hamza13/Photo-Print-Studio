import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, FlipHorizontal2, FlipVertical2, Maximize2, RotateCcw, RotateCw } from 'lucide-react';
import { DEFAULT_CROP, FIT_MODE } from '@photoprint/shared';
import { Button, Divider, IconButton, Modal, PropertyField, Slider, Tooltip } from '../../../components/ui/index.js';
import { useRaster } from '../../../hooks/useRaster.js';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { CROP_ASPECT_PRESETS } from '../../../config/editorConfig.js';
import { rotatedBounds } from '../../../engines/image/pipeline.js';
import { assessResolution, formatLength, mmToPixels, round } from '../../../engines/measurement/index.js';
import { cn } from '../../../utils/cn.js';

/**
 * Interactive crop and transform.
 *
 * The stage is the *oriented* bitmap — flip and rotation are applied by the same
 * raster pipeline the PDF uses — so the normalised rectangle the user drags lives
 * in exactly the coordinate space `cropRectangleInPixels` later reads. One
 * rectangle, identical pixels at preview DPI and at 600 DPI export.
 *
 * @module features/image-editing/components/CropModal
 */
export function CropModal({ open, onClose, group, assetId }) {
  const assets = useProjectStore((state) => state.assets);
  const edits = useProjectStore((state) => state.edits);
  const dpi = useProjectStore((state) => state.dpi);
  const unit = useSettingsStore((state) => state.unit);
  const stageRef = useRef(null);

  const asset = assetId ? assets[assetId] : null;
  const [draft, setDraft] = useState({ ...DEFAULT_CROP });
  const [aspectId, setAspectId] = useState('free');
  const [grab, setGrab] = useState(null);

  useEffect(() => {
    if (!open || !assetId) return;
    setDraft({ ...DEFAULT_CROP, ...(useProjectStore.getState().edits[assetId]?.crop ?? {}) });
    setAspectId('free');
    setGrab(null);
  }, [open, assetId]);

  const oriented = asset
    ? rotatedBounds(asset.widthPx, asset.heightPx, draft.rotationDeg ?? 0)
    : { width: 1, height: 1 };

  /** Stage keeps the oriented aspect so normalised fractions map 1:1 to pixels. */
  const stage = useMemo(() => {
    const ratio = oriented.height / oriented.width;
    if (ratio >= STAGE_MAX_HEIGHT / STAGE_MAX_WIDTH) {
      return { widthPx: Math.round(STAGE_MAX_HEIGHT / ratio), heightPx: STAGE_MAX_HEIGHT };
    }
    return { widthPx: STAGE_MAX_WIDTH, heightPx: Math.round(STAGE_MAX_WIDTH * ratio) };
  }, [oriented.height, oriented.width]);

  /** Oriented source, un-cropped, at stage size. */
  const orientedRaster = useRaster(
    open && asset
      ? {
          assetId,
          crop: { ...draft, x: 0, y: 0, width: 1, height: 1 },
          widthPx: stage.widthPx,
          heightPx: stage.heightPx,
          forceFormat: 'jpeg',
        }
      : null,
  );

  const photoWidthMm = group?.widthMm ?? 35;
  const photoHeightMm = group?.heightMm ?? 45;

  /** Print-size preview, rendered through the export pipeline at screen density. */
  const printRaster = useRaster(
    open && asset
      ? { assetId, crop: draft, adjustments: edits[assetId]?.adjustments, widthMm: photoWidthMm, heightMm: photoHeightMm, dpi: 96 }
      : null,
  );

  const cropPixelsWide = Math.round(draft.width * oriented.width);
  const verdict = asset ? assessResolution(cropPixelsWide, photoWidthMm, dpi) : null;
  const aspect = CROP_ASPECT_PRESETS.find((preset) => preset.id === aspectId)?.ratio ?? null;
  const lockRatio = aspect ?? photoWidthMm / photoHeightMm;

  const toFraction = useCallback(
    (clientX, clientY) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return null;
      return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
    },
    [],
  );

  useEffect(() => {
    if (!grab) return undefined;

    function onPointerMove(event) {
      const point = toFraction(event.clientX, event.clientY);
      if (!point) return;
      setDraft((current) => (grab.mode === 'move' ? moveCrop(current, grab, point) : resizeCrop(current, grab, point, aspect)));
    }

    function onPointerUp() {
      setGrab(null);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [grab, aspect, toFraction]);

  if (!asset) {
    return (
      <Modal open={open} onClose={onClose} title="Crop & transform" size="medium">
        <p className="text-xs text-ink-muted">
          This photograph is not available in memory any more. Reload it from the saved project, or upload the original
          again, to crop it.
        </p>
      </Modal>
    );
  }

  const box = {
    left: draft.x * stage.widthPx,
    top: draft.y * stage.heightPx,
    width: draft.width * stage.widthPx,
    height: draft.height * stage.heightPx,
  };

  function startGrab(mode, event) {
    event.preventDefault();
    event.stopPropagation();
    const point = toFraction(event.clientX, event.clientY);
    setGrab({ mode, start: draft, point: point ?? { x: 0, y: 0 } });
  }

  function rotate(deltaDeg) {
    setDraft((current) => ({ ...current, rotationDeg: normAngle((current.rotationDeg ?? 0) + deltaDeg) }));
  }

  function setWidthFraction(width) {
    setDraft((current) => resizeToWidth(current, width, lockRatio));
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Crop ${asset.name}`}
      description={`You are choosing the area that prints at ${round(photoWidthMm, 2)} x ${round(photoHeightMm, 2)} mm. The original file is never modified.`}
      size="wide"
      footer={
        <>
          <Button size="small" variant="ghost" onClick={() => setDraft({ ...DEFAULT_CROP })}>
            Reset everything
          </Button>
          <Button size="small" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="primary"
            icon={Check}
            onClick={() => {
              useProjectStore.getState().updateCrop(assetId, draft);
              onClose?.();
            }}
          >
            Apply crop
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <div
            ref={stageRef}
            onPointerDown={(event) => {
              const point = toFraction(event.clientX, event.clientY);
              if (!point) return;
              const inside =
                point.x >= draft.x && point.x <= draft.x + draft.width && point.y >= draft.y && point.y <= draft.y + draft.height;
              if (inside) {
                startGrab('move', event);
                return;
              }
              /** Clicking outside recentres the rectangle there. */
              setDraft((current) => clampCrop({ ...current, x: point.x - current.width / 2, y: point.y - current.height / 2 }));
            }}
            className="relative touch-none select-none overflow-hidden rounded-control border border-line bg-surface-sunken"
            style={{ width: stage.widthPx, height: stage.heightPx }}
          >
            {orientedRaster.url ? (
              <img src={orientedRaster.url} alt={`${asset.name} rotated and flipped`} draggable={false} className="absolute inset-0 size-full" />
            ) : (
              <span className="flex size-full items-center justify-center text-2xs text-ink-faint">preparing image…</span>
            )}
            <div
              className="pointer-events-none absolute inset-0 bg-ink/50"
              style={{ clipPath: outsideRectPath(box, stage) }}
            />
            <div className="absolute border border-accent" style={box}>
              <span className="pointer-events-none absolute inset-[5px] border border-white/35" />
              {CORNERS.map((corner) => (
                <span
                  key={corner.key}
                  onPointerDown={(event) => startGrab(corner.key, event)}
                  className={cn('absolute size-3.5 rounded-[3px] border border-accent bg-surface', corner.className)}
                />
              ))}
            </div>
          </div>

          <p className="tabular text-2xs text-ink-faint">
            {cropPixelsWide} x {Math.round(draft.height * oriented.height)} of {oriented.width} x {oriented.height} source px
          </p>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex items-center gap-1">
            <Tooltip label="Turn 90° left">
              <IconButton icon={RotateCcw} label="Rotate 90 degrees left" onClick={() => rotate(-90)} />
            </Tooltip>
            <Tooltip label="Turn 90° right">
              <IconButton icon={RotateCw} label="Rotate 90 degrees right" onClick={() => rotate(90)} />
            </Tooltip>
            <Tooltip label="Mirror left-right">
              <IconButton
                icon={FlipHorizontal2}
                label="Flip horizontally"
                active={Boolean(draft.flipX)}
                onClick={() => setDraft((current) => ({ ...current, flipX: !current.flipX }))}
              />
            </Tooltip>
            <Tooltip label="Mirror top-bottom">
              <IconButton
                icon={FlipVertical2}
                label="Flip vertically"
                active={Boolean(draft.flipY)}
                onClick={() => setDraft((current) => ({ ...current, flipY: !current.flipY }))}
              />
            </Tooltip>
            <Tooltip label="Use the whole photo">
              <IconButton
                icon={Maximize2}
                label="Show the whole photo"
                onClick={() => setDraft((current) => ({ ...current, x: 0, y: 0, width: 1, height: 1 }))}
              />
            </Tooltip>
            <span className="tabular ml-auto text-2xs text-ink-muted">{round(draft.rotationDeg ?? 0, 1)}&deg;</span>
          </div>

          <Slider
            label="Zoom into source"
            value={Math.round(100 / draft.width)}
            min={100}
            max={500}
            step={1}
            unit="%"
            defaultValue={100}
            onChange={setWidthFraction}
            onReset={() => setDraft((current) => ({ ...current, x: 0, y: 0, width: 1, height: 1 }))}
          />

          <PropertyField
            type="tabs"
            label="Aspect lock"
            size="small"
            value={aspectId}
            options={CROP_ASPECT_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))}
            onChange={(id) => {
              setAspectId(id);
              const ratio = CROP_ASPECT_PRESETS.find((preset) => preset.id === id)?.ratio;
              if (ratio) setDraft((current) => fitRatio(current, ratio));
            }}
            hint={
              aspect
                ? 'The rectangle keeps this shape while you drag.'
                : `Free shape. The group's own ${round(photoWidthMm, 1)}:${round(photoHeightMm, 1)} ratio is used when you zoom.`
            }
          />

          <PropertyField
            type="tabs"
            label="Frame fit"
            size="small"
            value={draft.fit ?? FIT_MODE.COVER}
            options={[
              { value: FIT_MODE.COVER, label: 'Fill the frame', tooltip: 'The selection fills the print area; edges may be trimmed.' },
              { value: FIT_MODE.CONTAIN, label: 'Whole selection', tooltip: 'The selection is fully visible; the page colour shows around it.' },
            ]}
            onChange={(fit) => setDraft((current) => ({ ...current, fit }))}
          />

          <Divider />

          <div className="grid grid-cols-2 gap-3">
            <PropertyField type="custom" label="Rectangle position" hint="percent of the source">
              <div className="grid grid-cols-2 gap-1.5">
                <PercentField value={draft.x} label="left" onChange={(x) => setDraft((current) => clampCrop({ ...current, x }))} />
                <PercentField value={draft.y} label="top" onChange={(y) => setDraft((current) => clampCrop({ ...current, y }))} />
              </div>
            </PropertyField>
            <PropertyField type="custom" label="Rectangle size" hint="percent of the source">
              <div className="grid grid-cols-2 gap-1.5">
                <PercentField value={draft.width} label="wide" onChange={(width) => setWidthFraction(100 * width)} />
                <PercentField
                  value={draft.height}
                  label="tall"
                  onChange={(height) => setDraft((current) => clampCrop({ ...current, height }))}
                />
              </div>
            </PropertyField>
          </div>

          <div className="flex items-center gap-3 rounded-control border border-line bg-surface-muted p-2">
            <div
              className="shrink-0 overflow-hidden rounded-[5px] border border-line bg-paper"
              style={{ width: 62, height: round((62 * photoHeightMm) / photoWidthMm, 0) }}
            >
              {printRaster.url ? (
                <img src={printRaster.url} alt="How this photo will print" className="size-full object-contain" />
              ) : (
                <span className="flex size-full items-center justify-center text-[9px] text-ink-faint">rendering…</span>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-2xs font-semibold uppercase tracking-wide text-ink-muted">Print result</span>
              <span className="tabular text-2xs text-ink">
                {formatLength(photoWidthMm, unit, { decimals: 1 })} x {formatLength(photoHeightMm, unit, { decimals: 1 })} ·{' '}
                {mmToPixels(photoWidthMm, dpi)} x {mmToPixels(photoHeightMm, dpi)} px at {dpi} DPI
              </span>
              {verdict ? (
                <span
                  className={cn(
                    'text-2xs leading-4',
                    verdict.level === 'ok' && 'text-success',
                    verdict.level === 'warning' && 'text-warning',
                    verdict.level === 'error' && 'text-danger',
                  )}
                >
                  {round(verdict.dpi)} DPI effective — {verdict.message}
                </span>
              ) : null}
            </div>
          </div>

          <p className="text-2xs leading-4 text-ink-faint">
            Cropping throws away pixels: the effective DPI shown here is what the printer receives, and nothing can add
            detail back. Cancel discards these settings; Apply stores them and the original stays untouched.
          </p>
        </div>
      </div>
    </Modal>
  );
}

const STAGE_MAX_WIDTH = 420;
const STAGE_MAX_HEIGHT = 330;
const MIN_FRACTION = 0.02;

const CORNERS = [
  { key: 'nw', className: '-left-2 -top-2 cursor-nwse-resize' },
  { key: 'ne', className: '-right-2 -top-2 cursor-nesw-resize' },
  { key: 'sw', className: '-bottom-2 -left-2 cursor-nesw-resize' },
  { key: 'se', className: '-bottom-2 -right-2 cursor-nwse-resize' },
];

/**
 * Paints the area outside the crop rectangle. The polygon traces the stage edge,
 * then the rectangle, so the fill rule leaves the selection clear.
 */
function outsideRectPath(box, stage) {
  const l = Math.max(0, box.left);
  const t = Math.max(0, box.top);
  const r = Math.min(stage.widthPx, box.left + box.width);
  const b = Math.min(stage.heightPx, box.top + box.height);
  return `polygon(0 0, 0 100%, ${l}px 100%, ${l}px ${t}px, ${r}px ${t}px, ${r}px ${b}px, ${l}px ${b}px, ${l}px 100%, 100% 100%, 100% 0, 0 0)`;
}

function normAngle(deg) {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

function moveCrop(current, grab, point) {
  return clampCrop({
    ...current,
    x: grab.start.x + (point.x - grab.point.x),
    y: grab.start.y + (point.y - grab.point.y),
  });
}

/**
 * Corner drag with the opposite corner pinned, honouring the aspect lock when one
 * is active.
 */
function resizeCrop(current, grab, point, aspect) {
  const start = grab.start;
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  const draggingEast = grab.mode === 'ne' || grab.mode === 'se';
  const draggingSouth = grab.mode === 'se' || grab.mode === 'sw';

  const anchorX = draggingEast ? start.x : right;
  const anchorY = draggingSouth ? start.y : bottom;
  const width = clampFraction(Math.abs(point.x - anchorX));
  const rawHeight = clampFraction(Math.abs(point.y - anchorY));
  const height = aspect ? clampFraction(width / aspect) : rawHeight;

  return clampCrop({
    ...current,
    width,
    height,
    x: draggingEast ? anchorX : anchorX - width,
    y: draggingSouth ? anchorY : anchorY - height,
  });
}

/** Zoom keeps the centre and the locked shape. */
function resizeToWidth(current, percent, ratio) {
  const width = clampFraction(percent / 100);
  const height = current.width > 0 ? clampFraction(current.height * (width / current.width)) : clampFraction(width / ratio);
  return keepCentre(current, { width, height });
}

function fitRatio(crop, ratio) {
  const width = clampFraction(Math.min(1, crop.height * ratio));
  return keepCentre(crop, { width, height: clampFraction(width / ratio) });
}

/** Resizing must not slide the selection across the photo. */
function keepCentre(crop, next) {
  const centreX = crop.x + crop.width / 2;
  const centreY = crop.y + crop.height / 2;
  return clampCrop({ ...crop, ...next, x: centreX - next.width / 2, y: centreY - next.height / 2 });
}

function clampCrop(crop) {
  const width = clampFraction(crop.width);
  const height = clampFraction(crop.height);
  return {
    ...crop,
    width,
    height,
    x: Math.max(0, Math.min(1 - width, crop.x)),
    y: Math.max(0, Math.min(1 - height, crop.y)),
  };
}

function clampFraction(value) {
  if (!Number.isFinite(value)) return MIN_FRACTION;
  return Math.max(MIN_FRACTION, Math.min(1, value));
}

function PercentField({ value, label, onChange }) {
  return (
    <label className="flex items-center gap-1">
      <input
        type="number"
        min={0}
        max={100}
        step={0.5}
        value={round(value * 100, 1)}
        aria-label={`Crop ${label}: percent of source`}
        onChange={(event) => onChange(Math.max(0, Math.min(100, Number(event.target.value) || 0)) / 100)}
        className="tabular h-7 w-full min-w-0 rounded-control border border-line bg-surface px-1.5 text-2xs text-ink outline-none focus:border-accent"
      />
      <span className="shrink-0 text-2xs text-ink-faint">{label}</span>
    </label>
  );
}
