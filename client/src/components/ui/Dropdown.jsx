import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * Lightweight menu for grouped actions (file menu, page menu). Closes on outside
 * click and Escape; items are data, not bespoke components.
 *
 * @module components/ui/Dropdown
 */
export function Dropdown({ trigger, items, align = 'left', label, className, menuClassName }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function onPointerDown(event) {
      if (root.current && !root.current.contains(event.target)) setOpen(false);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className="flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
      >
        {trigger}
        <ChevronDown size={13} className={cn('text-ink-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            'absolute top-[calc(100%+4px)] z-30 min-w-[13rem] overflow-hidden rounded-panel border border-line bg-surface py-1 shadow-lg',
            align === 'right' ? 'right-0' : 'left-0',
            menuClassName,
          )}
        >
          {items.map((item) =>
            item.separator ? (
              <div key={item.key ?? item.label} className="my-1 border-t border-line" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
                className={cn(
                  'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs',
                  'disabled:opacity-40 disabled:pointer-events-none',
                  item.danger ? 'text-danger hover:bg-danger/10' : 'text-ink hover:bg-surface-muted',
                )}
              >
                {item.icon ? <item.icon size={14} className="shrink-0 text-ink-muted" /> : null}
                <span className="flex-1">{item.label}</span>
                {item.hint ? <span className="text-2xs text-ink-faint">{item.hint}</span> : null}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
