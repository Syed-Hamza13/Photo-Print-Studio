import { cn } from '../../utils/cn.js';

/**
 * Segmented control for small mutually exclusive choices — orientation,
 * alignment, border mode preview, sidebar tabs.
 *
 * @module components/ui/Tabs
 */
export function Tabs({ value, options, onChange, size = 'medium', className, fill = true }) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center gap-0.5 rounded-control border border-line bg-surface-sunken p-0.5',
        fill && 'w-full',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            role="tab"
            type="button"
            aria-selected={active}
            title={option.tooltip ?? option.label}
            onClick={() => onChange?.(option.value)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-[5px] font-medium transition-colors',
              size === 'small' ? 'h-[22px] px-1.5 text-2xs' : 'h-7 px-2 text-xs',
              active ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {option.icon ? <option.icon size={13} /> : null}
            {option.label ? <span className="truncate">{option.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
