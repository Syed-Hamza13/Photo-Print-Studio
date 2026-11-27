import { cn } from '../../utils/cn.js';
import { RotateCcw } from 'lucide-react';
import { IconButton } from './IconButton.jsx';

/**
 * Slider plus its numeric read-out. `onChange` fires continuously so the canvas
 * can repaint cheaply; `onCommit` fires on release so the undo stack records one
 * step per drag instead of sixty.
 *
 * @module components/ui/Slider
 */
export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit,
  onChange,
  onCommit,
  onReset,
  defaultValue,
  disabled = false,
  className,
}) {
  const numeric = Number.isFinite(value) ? value : (defaultValue ?? min);
  const isDefault = defaultValue == null || Math.abs(numeric - defaultValue) < 1e-6;

  return (
    <div className={cn('flex flex-col gap-1', disabled && 'opacity-55', className)}>
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">{label}</span>
          <span className="flex items-center gap-1">
            <span className="tabular text-2xs text-ink">
              {numeric}
              {unit ? <span className="text-ink-faint">{unit}</span> : null}
            </span>
            {!isDefault && onReset ? (
              <IconButton icon={RotateCcw} size="small" label={`Reset ${label}`} onClick={onReset} className="size-4" />
            ) : null}
          </span>
        </div>
      ) : null}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={numeric}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange?.(Number(event.target.value))}
        onPointerUp={(event) => onCommit?.(Number(event.target.value))}
        onKeyUp={(event) => onCommit?.(Number(event.target.value))}
        className="h-4 w-full cursor-pointer appearance-none bg-transparent disabled:cursor-not-allowed"
      />
    </div>
  );
}
