import { cn } from '../../utils/cn.js';

/**
 * On/off switch for binary settings that need a clearer state than a checkbox.
 *
 * @module components/ui/Toggle
 */
export function Toggle({ checked, onChange, label, description, disabled = false, className }) {
  return (
    <label
      className={cn('flex cursor-pointer items-center justify-between gap-3 select-none', disabled && 'cursor-not-allowed opacity-55', className)}
    >
      <span className="flex flex-col">
        <span className="text-xs leading-4 text-ink">{label}</span>
        {description ? <span className="text-2xs leading-4 text-ink-muted">{description}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn(
          'relative h-[18px] w-8 shrink-0 rounded-full border transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          checked ? 'border-accent bg-accent' : 'border-line-strong bg-surface-sunken',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 size-[13px] -translate-y-1/2 rounded-full bg-surface shadow transition-all',
            checked ? 'left-[16px]' : 'left-[2px]',
          )}
        />
      </button>
    </label>
  );
}
