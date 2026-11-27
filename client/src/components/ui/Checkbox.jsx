import { Check } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * @module components/ui/Checkbox
 */
export function Checkbox({ checked, onChange, label, description, disabled = false, className }) {
  return (
    <label
      className={cn('flex cursor-pointer items-start gap-2 select-none', disabled && 'cursor-not-allowed opacity-55', className)}
    >
      <input
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="sr-only"
      />
      <span
        aria-hidden
        className={cn(
          'mt-px flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
          checked ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface',
        )}
      >
        {checked ? <Check size={12} strokeWidth={3} /> : null}
      </span>
      <span className="flex flex-col">
        <span className="text-xs leading-4 text-ink">{label}</span>
        {description ? <span className="text-2xs leading-4 text-ink-muted">{description}</span> : null}
      </span>
    </label>
  );
}
