import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, Maximize, Plus } from 'lucide-react';
import { BASE_PIXELS_PER_MM, clampZoom, useEditorStore, zoomToFitSheet } from '../../store/useEditorStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useSettingsStore } from '../../store/useSettingsStore.js';
import { SheetPreview } from '../common/SheetPreview.jsx';
import { SheetRulers } from '../common/SheetRulers.jsx';
import { EmptyState } from '../feedback/EmptyState.jsx';
import { BusyOverlay } from '../feedback/ProgressBar.jsx';
import { Button, IconButton, Tabs, Tooltip } from '../ui/index.js';
import { formatLength } from '../../engines/measurement/index.js';
import { cn } from '../../utils/cn.js';

const RULER_GUTTER = 30;
/** The stage wrapper's padding: `p-5` all round, plus the ruler gutter on the leading edges. */
const STAGE_PADDING = 20;

/**
 * The centre workspace: rulers, the physical sheet and viewport control.
 *
 * Zoom is a screen-scale multiplier only. A drag resolves back to millimetres
 * before it touches the document, so panning and zooming can never change a print
 * measurement.
 *
 * @module components/layout/Workspace
 */
export function Workspace({ layout, selectedKey, onSelectPlacement, onFiles, onCreateGroup }) {
  const scrollRef = useRef(null);
  const stageRef = useRef(null);
  const setViewport = useEditorStore((state) => state.setViewport);
  const setZoom = useEditorStore((state) => state.setZoom);
  const fitZoom = useEditorStore((state) => state.fitZoom);
  const zoom = useEditorStore((state) => state.zoom);
  const viewport = useEditorStore((state) => state.viewport);
  const fitToScreen = useEditorStore((state) => state.fitToScreen);
  const previewMode = useEditorStore((state) => state.previewMode);
  const activeTool = useEditorStore((state) => state.activeTool);
  const busy = useEditorStore((state) => state.busy);
  const unit = useSettingsStore((state) => state.unit);
  const guides = useSettingsStore((state) => state.guides);

  const [pageIndex, setPageIndex] = useState(0);
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState(null);
  const [fitNonce, setFitNonce] = useState(0);

  const pixelsPerMm = BASE_PIXELS_PER_MM * zoom;
  const pageCount = Math.max(1, layout.pageCount);
  const sheetWidthPx = layout.page.widthMm * pixelsPerMm;
  const sheetHeightPx = layout.page.heightMm * pixelsPerMm;

  useEffect(() => {
    if (pageIndex >= pageCount) setPageIndex(0);
  }, [pageCount, pageIndex]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;

    const report = () => setViewport({ width: node.clientWidth, height: node.clientHeight });
    const observer = new ResizeObserver(report);
    observer.observe(node);
    report();

    return () => observer.disconnect();
  }, [setViewport]);

  useEffect(() => {
    if (!fitToScreen) return;
    const availableX = viewport.width - RULER_GUTTER - STAGE_PADDING * 2;
    const availableY = viewport.height - RULER_GUTTER - STAGE_PADDING * 2;
    if (availableX <= 0 || availableY <= 0) return;
    const next = zoomToFitSheet(layout.page.widthMm, layout.page.heightMm, availableX, availableY);
    /** Scrollbars appearing and disappearing must not start a zoom fight. */
    if (Math.abs(next - zoom) < 0.005) return;
    fitZoom(next);
  }, [fitToScreen, fitNonce, viewport, zoom, fitZoom, layout.page.widthMm, layout.page.heightMm]);

  const onWheel = useCallback(
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom(clampZoom(zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
    },
    [setZoom, zoom],
  );

  const toSheetMm = useCallback(
    (clientX, clientY) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return null;
      return { xMm: (clientX - rect.left) / pixelsPerMm, yMm: (clientY - rect.top) / pixelsPerMm };
    },
    [pixelsPerMm],
  );

  const placementAt = useCallback(
    (target) => {
      const node = target?.closest?.('[data-placement]');
      if (!node) return null;
      return layout.placements.find((placement) => placement.key === node.dataset.placement) ?? null;
    },
    [layout.placements],
  );

  const onPointerDown = useCallback(
    (event) => {
      const placement = placementAt(event.target);
      if (!placement) return;

      event.preventDefault();
      onSelectPlacement?.(placement);

      if (previewMode || activeTool !== 'select' || placement.lockedPosition) return;

      const origin = toSheetMm(event.clientX, event.clientY);
      if (!origin) return;
      setDrag({ placement, origin, startXMm: placement.xMm, startYMm: placement.yMm, xMm: placement.xMm, yMm: placement.yMm, moved: false });
    },
    [activeTool, onSelectPlacement, placementAt, previewMode, toSheetMm],
  );

  useEffect(() => {
    if (!drag) return undefined;

    function onPointerMove(event) {
      const point = toSheetMm(event.clientX, event.clientY);
      if (!point) return;

      const { snapToGrid, gridMm } = useSettingsStore.getState().guides;
      const snap = snapToGrid && gridMm > 0 ? gridMm : 0.1;
      const xMm = roundTo(drag.startXMm + (point.xMm - drag.origin.xMm), snap);
      const yMm = roundTo(drag.startYMm + (point.yMm - drag.origin.yMm), snap);

      setDrag((current) => (current ? { ...current, xMm, yMm, moved: xMm !== current.placement.xMm || yMm !== current.placement.yMm } : current));
    }

    function onPointerUp() {
      setDrag((current) => {
        if (current.moved && Number.isFinite(current.xMm)) {
          useProjectStore.getState().setGroupOverride(current.placement.groupId, {
            slotIndex: current.placement.slotIndex,
            pageIndex: current.placement.pageIndex,
            xMm: current.xMm,
            yMm: current.yMm,
            lockedPosition: true,
          });
        }
        return null;
      });
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [drag, toSheetMm]);

  const ghostStyle = useMemo(
    () =>
      drag?.moved
        ? {
            left: drag.xMm * pixelsPerMm,
            top: drag.yMm * pixelsPerMm,
            width: drag.placement.widthMm * pixelsPerMm,
            height: drag.placement.heightMm * pixelsPerMm,
          }
        : null,
    [drag, pixelsPerMm],
  );

  const dropProps = useWorkspaceDropZone(onFiles);

  return (
    <section className="relative flex min-w-0 flex-1 flex-col bg-canvas">
      <header className="flex items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
        <div className="flex items-center gap-0.5">
          <IconButton
            icon={ChevronLeft}
            label="Previous sheet page"
            disabled={pageIndex === 0}
            onClick={() => setPageIndex((index) => Math.max(0, index - 1))}
          />
          <span className="tabular w-[4.75rem] text-center text-2xs text-ink-muted">
            Page {pageIndex + 1} of {pageCount}
          </span>
          <IconButton
            icon={ChevronRight}
            label="Next sheet page"
            disabled={pageIndex >= pageCount - 1}
            onClick={() => setPageIndex((index) => Math.min(pageCount - 1, index + 1))}
          />
        </div>

        <span className="tabular text-2xs text-ink-faint">
          {formatLength(layout.page.widthMm, unit)} x {formatLength(layout.page.heightMm, unit)}
        </span>

        <div className="ml-auto flex items-center gap-2">
          {pageCount > 1 ? (
            <Tabs
              size="small"
              fill={false}
              value={pageIndex}
              onChange={setPageIndex}
              options={layout.pages.map((entry, index) => ({
                value: index,
                label: `P${index + 1}`,
                tooltip: `${entry.placements.length} photos`,
              }))}
            />
          ) : null}
          <Tooltip label="Fit the sheet to this window">
            <IconButton
              icon={Maximize}
              label="Fit sheet to window"
              active={fitToScreen}
              onClick={() => {
                useEditorStore.setState({ fitToScreen: true });
                setFitNonce((value) => value + 1);
              }}
            />
          </Tooltip>
          <span className="tabular w-11 text-right text-2xs text-ink-muted">{Math.round(zoom * 100)}%</span>
        </div>
      </header>

      <div
        ref={scrollRef}
        onWheel={onWheel}
        onScroll={(event) => setScroll({ x: event.target.scrollLeft, y: event.target.scrollTop })}
        className={cn('scrollbar-thin relative flex-1 overflow-auto', dropProps.isOver && 'ring-2 ring-inset ring-accent')}
        {...dropProps.handlers}
      >
        <div
          className="min-h-full min-w-full p-5"
          style={{ paddingLeft: RULER_GUTTER + STAGE_PADDING, paddingTop: RULER_GUTTER + STAGE_PADDING }}
        >
          <div className="relative" style={{ width: sheetWidthPx, height: sheetHeightPx }}>
            {guides.showRulers ? (
              <>
                <div className="pointer-events-none absolute z-20 flex" style={{ left: -RULER_GUTTER, top: -RULER_GUTTER }}>
                  <span className="flex items-center justify-center border-b border-r border-line bg-surface-muted text-[8px] uppercase text-ink-faint" style={{ width: RULER_GUTTER, height: RULER_GUTTER }}>
                    {unit}
                  </span>
                  <SheetRulers orientation="horizontal" lengthMm={layout.page.widthMm} breadthMm={layout.page.heightMm} pixelsPerMm={pixelsPerMm} unit={unit} scroll={scroll.x} />
                </div>
                <div className="pointer-events-none absolute z-20 flex flex-col" style={{ left: -RULER_GUTTER, top: -RULER_GUTTER }}>
                  <span style={{ width: RULER_GUTTER, height: RULER_GUTTER }} />
                  <SheetRulers orientation="vertical" lengthMm={layout.page.widthMm} breadthMm={layout.page.heightMm} pixelsPerMm={pixelsPerMm} unit={unit} scroll={scroll.y} />
                </div>
              </>
            ) : null}

            <div
              ref={stageRef}
              className="relative touch-none select-none"
              onPointerDown={onPointerDown}
              style={{ width: sheetWidthPx, height: sheetHeightPx }}
            >
              <SheetPreview
                layout={layout}
                pageIndex={pageIndex}
                pixelsPerMm={pixelsPerMm}
                selectedKey={selectedKey}
                onSelectPlacement={onSelectPlacement}
              />
              {ghostStyle ? (
                <div className="pointer-events-none absolute z-30 border border-accent bg-accent-soft/50" style={ghostStyle} />
              ) : null}
            </div>
          </div>

          {!layout.placements.length ? (
            <div className="mx-auto mt-6 max-w-xl">
              <EmptyState
                icon={Images}
                title="Drop photographs here"
                description="JPG, PNG or WEBP. Files are read in this browser and are never uploaded for storage. Each person becomes a photo group with its own size and copy count."
                action={
                  <div className="flex items-center gap-2">
                    <Button variant="primary" size="small" icon={Plus} onClick={onCreateGroup}>
                      Add photo group
                    </Button>
                    <span className="text-2xs text-ink-faint">Ctrl + scroll to zoom · drag a photo to place it</span>
                  </div>
                }
              />
            </div>
          ) : null}
        </div>
      </div>

      <BusyOverlay busy={busy} />
    </section>
  );
}

function roundTo(value, step) {
  return Math.round(value / step) * step;
}

/** Whole centre pane is a valid file target. */
function useWorkspaceDropZone(onFiles) {
  const [isOver, setIsOver] = useState(false);

  return {
    isOver,
    handlers: {
      onDragOver: (event) => {
        if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
        event.preventDefault();
        setIsOver(true);
      },
      onDragLeave: (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setIsOver(false);
      },
      onDrop: (event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return;
        event.preventDefault();
        setIsOver(false);
        onFiles?.(files);
      },
    },
  };
}
