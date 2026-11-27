import { Loader } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * Determinate or indeterminate progress bar. `progress` is 0..1; omit it for an
 * operation whose length cannot be known.
 *
 * @module components/feedback/ProgressBar
 */
export function ProgressBar({ progress, label, className, tone = 'accent' }) {
  const indeterminate = progress == null;
  const percent = indeterminate ? 40 : Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label ? (
        <div className="flex items-center justify-between text-2xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            {indeterminate ? <Loader size={11} className="animate-spin" /> : null}
            {label}
          </span>
          {!indeterminate ? <span className="tabular">{percent}%</span> : null}
        </div>
      ) : null}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-200',
            tone === 'accent' && 'bg-accent',
            tone === 'success' && 'bg-success',
            tone === 'warning' && 'bg-warning',
            tone === 'danger' && 'bg-danger',
            indeterminate && 'animate-pulse',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Blocks the workspace while the raster or PDF pipeline runs, so a second click
 * cannot start a competing export.
 *
 * @module components/feedback/BusyOverlay
 */
export function BusyOverlay({ busy }) {
  if (!busy) return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/70 backdrop-blur-[1px]">
      <div className="w-72 rounded-panel border border-line bg-surface p-4 shadow-lg">
        <p className="mb-2 flex items-center gap-2 text-xs font-medium text-ink">
          <Loader size={14} className="animate-spin text-accent" />
          {busy.stage}
        </p>
        <ProgressBar progress={busy.indeterminate ? null : (busy.progress ?? 0)} />
      </div>
    </div>
  );
}
