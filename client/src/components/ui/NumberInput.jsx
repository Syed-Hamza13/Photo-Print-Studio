import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { IconButton } from './IconButton.jsx';

function toDisplay(value, precision) {
  if (value == null || Number.isNaN(value)) return '';
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(precision)));
}

/**
 * Numeric field that tolerates an in-progress edit ("3.", "-", "") without
 * firing nonsense values, and steps with the keyboard or the spinner.
 *
 * @module components/ui/NumberInput
 */
export function NumberInput({
  value,
  onChange,
  onCommit,
  min = -Infinity,
  max = Infinity,
  step = 1,
  precision = 3,
  unit,
  label,
  placeholder = '0',
  disabled = false,
  invalid = false,
  allowEmpty = false,
  size = 'medium',
  className,
  id,
}) {
  const [text, setText] = useState(() => toDisplay(value, precision));
  const focused = useRef(false);
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  useEffect(() => {
    if (focused.current) return;
    setText(toDisplay(value, precision));
  }, [value, precision]);

  function emit(raw) {
    if (raw.trim() === '') {
      if (allowEmpty) onChange(null);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    onChange(Math.min(max, Math.max(min, parsed)));
  }

  function nudge(direction) {
    const current = Number.isFinite(value) ? value : 0;
    const next = Number((current + direction * step).toFixed(precision));
    const clamped = Math.min(max, Math.max(min, next));
    setText(toDisplay(clamped, precision));
    onChange(clamped);
    onCommit?.(clamped);
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label ? (
        <label htmlFor={inputId} className="text-2xs font-medium uppercase tracking-wide text-ink-muted">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'flex items-center rounded-control border bg-surface',
          size === 'small' ? 'h-7' : 'h-8',
          invalid ? 'border-danger' : 'border-line focus-within:border-accent',
          disabled && 'opacity-55',
        )}
      >
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          value={text}
          placeholder={placeholder}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(event) => {
            setText(event.target.value);
            emit(event.target.value);
          }}
          onBlur={(event) => {
            focused.current = false;
            const parsed = Number(event.target.value);
            setText(toDisplay(Number.isFinite(parsed) ? parsed : value, precision));
            onCommit?.(Number.isFinite(parsed) ? parsed : value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              nudge(1);
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              nudge(-1);
            } else if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
          }}
          className="tabular w-full bg-transparent px-2 text-xs outline-none placeholder:text-ink-faint"
        />
        {unit ? <span className="pr-1 text-2xs text-ink-faint">{unit}</span> : null}
        <span className="flex flex-col border-l border-line">
          <IconButton
            icon={ChevronUp}
            size="small"
            className="size-[15px] border-b border-line [&>svg]:size-3"
            disabled={disabled}
            onClick={() => nudge(1)}
            tabIndex={-1}
          />
          <IconButton
            icon={ChevronDown}
            size="small"
            className="size-[15px] [&>svg]:size-3"
            disabled={disabled}
            onClick={() => nudge(-1)}
            tabIndex={-1}
          />
        </span>
      </div>
    </div>
  );
}
