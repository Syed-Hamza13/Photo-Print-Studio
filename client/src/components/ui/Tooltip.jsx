import { useState } from 'react';
import { cn } from '../../utils/cn.js';

const SIDE_CLASSES = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
  left: 'right-full top-1/2 -translate-y-1/2 mr-1.5',
  right: 'left-full top-1/2 -translate-y-1/2 ml-1.5',
};

/**
 * Pure CSS hover/focus tooltip — no floating-ui dependency, which keeps the
 * bundle honest for a label the user reads for one second.
 *
 * @module components/ui/Tooltip
 */
export function Tooltip({ label, side = 'top', shortcut, children, className, delay = 0 }) {
  const [visible, setVisible] = useState(false);

  if (!label) return children;

  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible ? (
        <span
          role="tooltip"
          style={{ transitionDelay: `${delay}ms` }}
          className={cn(
            'pointer-events-none absolute z-50 whitespace-nowrap rounded-[6px] bg-ink px-2 py-1 text-2xs font-medium',
            'text-white shadow-lg',
            SIDE_CLASSES[side] ?? SIDE_CLASSES.top,
          )}
        >
          {label}
          {shortcut ? <span className="ml-1.5 text-white/60">{shortcut}</span> : null}
        </span>
      ) : null}
    </span>
  );
}
