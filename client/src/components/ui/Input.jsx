import { forwardRef } from 'react';
import { cn } from '../../utils/cn.js';

/**
 * Text input with optional leading/trailing adornment.
 *
 * @module components/ui/Input
 */
export const Input = forwardRef(function Input(
  { label, suffix, prefix, invalid = false, size = 'medium', className, id, ...rest },
  ref,
) {
  const inputId = id ?? rest.name ?? (label ? String(label).toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label ? (
        <label htmlFor={inputId} className="text-2xs font-medium uppercase tracking-wide text-ink-muted">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'flex items-center gap-1 rounded-control border bg-surface px-2',
          size === 'small' ? 'h-7' : 'h-8',
          invalid ? 'border-danger' : 'border-line focus-within:border-accent',
        )}
      >
        {prefix ? <span className="text-2xs text-ink-faint">{prefix}</span> : null}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full bg-transparent text-xs outline-none placeholder:text-ink-faint',
            size === 'small' && 'py-0',
          )}
          {...rest}
        />
        {suffix ? <span className="text-2xs text-ink-faint">{suffix}</span> : null}
      </div>
    </div>
  );
});
