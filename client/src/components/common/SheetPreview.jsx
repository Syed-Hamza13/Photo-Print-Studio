import { memo, useMemo } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useRaster } from '../../hooks/useRaster.js';
import { borderRectMm } from '../../engines/render/sheetRenderer.js';
import { formatLength } from '../../engines/measurement/index.js';
import { cn } from '../../utils/cn.js';

/**
 * One printed photograph on the sheet preview.
 *
 * The bitmap comes from the shared raster pipeline at screen density, and its box
 * is the placement's real millimetre rectangle — so the preview can never drift
 * from what the PDF engine will place.
 */
const PlacementThumb = memo(function PlacementThumb({ placement, pixelsPerMm, selected, onSelect }) {
  const edits = useProjectStore((state) => state.edits[placement.assetId]);
  const crop = placement.crop ?? edits?.crop;
  const adjustments = placement.adjustments ?? edits?.adjustments;
  const raster = useRaster({
    assetId: placement.assetId,
    crop,
    adjustments,
    widthMm: placement.widthMm,
    heightMm: placement.heightMm,
    dpi: Math.round(pixelsPerMm * 25.4),
    background: placement.transparentBackground === false ? '#ffffff' : undefined,
  });

  const border = borderRectMm({ ...placement, border: placement.border ?? { mode: 'none', thicknessMm: 0 } });

  return (
    <div
      data-placement={placement.key}
      role="button"
      tabIndex={0}
      aria-label={`${placement.name} at ${formatLength(placement.xMm, 'mm', { decimals: 1 })}, ${formatLength(
        placement.yMm,
        'mm',
        { decimals: 1 },
      )}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.(placement);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect?.(placement);
        }
      }}
      className={cn(
        'absolute overflow-visible bg-surface outline-offset-1',
        selected ? 'z-20 outline outline-[1.5px] outline-accent' : 'hover:outline hover:outline-[1px] hover:outline-accent/60',
      )}
      style={{
        left: `${placement.xMm * pixelsPerMm}px`,
        top: `${placement.yMm * pixelsPerMm}px`,
        width: `${placement.widthMm * pixelsPerMm}px`,
        height: `${placement.heightMm * pixelsPerMm}px`,
      }}
    >
      {raster.url ? (
        <img
          src={raster.url}
          alt={placement.name}
          draggable={false}
          className="size-full select-none object-fill"
          style={{ imageRendering: pixelsPerMm > 6 ? 'pixelated' : 'auto' }}
        />
      ) : (
        <span className="flex size-full items-center justify-center bg-surface-sunken text-2xs text-ink-faint">
          {raster.error ? 'no preview' : '…'}
        </span>
      )}
      {border ? (
        <span
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            left: `${(border.x - placement.xMm) * pixelsPerMm}px`,
            top: `${(border.y - placement.yMm) * pixelsPerMm}px`,
            width: `${border.width * pixelsPerMm}px`,
            height: `${border.height * pixelsPerMm}px`,
            borderWidth: `${Math.max(1, (placement.border?.thicknessMm ?? 0) * pixelsPerMm)}px`,
            borderStyle: placement.border?.style === 'dashed' ? 'dashed' : placement.border?.style === 'dotted' ? 'dotted' : 'solid',
            borderColor: placement.border?.color ?? '#000000',
            opacity: placement.border?.opacity ?? 1,
          }}
        />
      ) : null}
      {placement.manual ? (
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 size-1.5 bg-accent"
          title="Manually positioned"
        />
      ) : null}
    </div>
  );
});

/**
 * The physical sheet.
 *
 * Width and height come from the paper millimetres times the current screen
 * scale, so the aspect ratio is the paper's real ratio at every zoom level.
 *
 * @module components/common/SheetPreview
 */
export function SheetPreview({ layout, pixelsPerMm, pageIndex = 0, onSelectPlacement, selectedKey }) {
  const guides = useSettingsStore((state) => state.guides);
  const paper = useProjectStore((state) => state.paper);
  const page = layout.pages[pageIndex];

  const widthPx = layout.page.widthMm * pixelsPerMm;
  const heightPx = layout.page.heightMm * pixelsPerMm;
  const scale = (mm) => mm * pixelsPerMm;

  const gridImage = useMemo(() => {
    if (!guides.showGrid || !layout.area || layout.area.widthMm <= 0) return undefined;
    const step = scale(guides.gridMm);
    if (step < 4) return undefined;
    return {
      backgroundImage:
        `linear-gradient(to right, rgba(31,111,235,0.10) 1px, transparent 1px),` +
        `linear-gradient(to bottom, rgba(31,111,235,0.10) 1px, transparent 1px)`,
      backgroundSize: `${step}px ${step}px`,
      backgroundPosition: `${scale(layout.area.xMm)}px ${scale(layout.area.yMm)}px`,
    };
  }, [guides.showGrid, guides.gridMm, pixelsPerMm, layout.area]);

  if (!page) {
    return (
      <div
        className="flex items-center justify-center rounded-[1px] border border-paper-edge bg-paper text-2xs text-ink-faint shadow-sm"
        style={{ width: widthPx, height: heightPx }}
      >
        Nothing fits this sheet yet
      </div>
    );
  }

  return (
    <div
      className="relative bg-paper shadow-[0_1px_3px_rgba(0,0,0,0.16),0_8px_24px_rgba(0,0,0,0.10)]"
      style={{ width: widthPx, height: heightPx, outline: '1px solid var(--color-paper-edge)' }}
    >
      <div className="absolute inset-0" style={{ background: paper.backgroundColor ?? '#ffffff', ...gridImage }} />

      {guides.showSafeArea ? (
        <div
          aria-hidden
          className="pointer-events-none absolute border border-dashed border-safe/70"
          style={{
            left: scale(paper.marginsMm.left + (guides.safeAreaMm ?? 3)),
            top: scale(paper.marginsMm.top + (guides.safeAreaMm ?? 3)),
            width: scale(Math.max(0, layout.area.widthMm - (guides.safeAreaMm ?? 3) * 2)),
            height: scale(Math.max(0, layout.area.heightMm - (guides.safeAreaMm ?? 3) * 2)),
          }}
        />
      ) : null}

      <div
        aria-hidden
        className="pointer-events-none absolute border border-line-strong/80"
        style={{
          left: scale(layout.area.xMm),
          top: scale(layout.area.yMm),
          width: scale(layout.area.widthMm),
          height: scale(layout.area.heightMm),
        }}
      />

      {guides.showCenterGuides ? (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute w-px bg-guide/40"
            style={{ left: scale(layout.page.widthMm / 2), top: 0, height: heightPx }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute h-px bg-guide/40"
            style={{ top: scale(layout.page.heightMm / 2), left: 0, width: widthPx }}
          />
        </>
      ) : null}

      {page.placements.map((placement) => (
        <PlacementThumb
          key={placement.key}
          placement={placement}
          pixelsPerMm={pixelsPerMm}
          /** `selectedKey` is `groupId:slotIndex`, so the highlight survives paging. */
          selected={Boolean(selectedKey) && placement.key.startsWith(`${selectedKey}:`)}
          onSelect={onSelectPlacement}
        />
      ))}
    </div>
  );
}
