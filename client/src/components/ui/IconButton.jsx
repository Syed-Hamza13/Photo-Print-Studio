import { forwardRef } from 'react';
import { cn } from '../../utils/cn.js';
import { Tooltip } from './Tooltip.jsx';

const SIZES = {
  small: 'size-6 rounded-[5px] [&>svg]:size-3.5',
  medium: 'size-7 rounded-control [&>svg]:size-4',
  large: 'size-9 rounded-control [&>svg]:size-[18px]',
};

/**
 * Square icon-only control. The tooltip is mandatory in practice: an icon
 * without a label fails the "every control is understandable" requirement.
 *
 * @module components/ui/IconButton
 */
export const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, side = 'top', shortcut, active = false, variant = 'ghost', size = 'medium', className, ...rest },
  ref,
) {
  const control = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
        'disabled:opacity-40 disabled:pointer-events-none',
        SIZES[size] ?? SIZES.medium,
        variant === 'ghost' && 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
        variant === 'solid' && 'bg-surface text-ink border border-line hover:bg-surface-muted',
        variant === 'danger' && 'text-danger hover:bg-danger/10',
        active && variant === 'ghost' && 'bg-accent-soft text-accent',
        className,
      )}
      {...rest}
    >
      {Icon ? <Icon /> : rest.children}
    </button>
  );

  return label ? (
    <Tooltip label={label} side={side} shortcut={shortcut}>
      {control}
    </Tooltip>
  ) : (
    control
  );
});
