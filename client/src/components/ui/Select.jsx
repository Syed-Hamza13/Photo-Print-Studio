import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * Native select styled to match the other controls. Options come from config or
 * constants, never from a hardcoded list inside a panel.
 *
 * @module components/ui/Select
 */
export function Select({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  size = 'medium',
  className,
  id,
}) {
  const selectId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label ? (
        <label htmlFor={selectId} className="text-2xs font-medium uppercase tracking-wide text-ink-muted">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'relative flex items-center rounded-control border border-line bg-surface hover:border-line-strong focus-within:border-accent',
          size === 'small' ? 'h-7' : 'h-8',
          disabled && 'opacity-55',
        )}
      >
        <select
          id={selectId}
          value={value ?? ''}
          disabled={disabled}
          onChange={(event) => onChange?.(event.target.value)}
          className="w-full appearance-none bg-transparent pl-2 pr-7 text-xs outline-none"
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} className="pointer-events-none absolute right-2 text-ink-faint" />
      </div>
    </div>
  );
}
