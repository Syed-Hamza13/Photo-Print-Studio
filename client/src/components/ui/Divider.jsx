import { cn } from '../../utils/cn.js';

/**
 * @module components/ui/Divider
 */
export function Divider({ vertical = false, className, label }) {
  if (vertical) return <span className={cn('mx-1 h-5 w-px shrink-0 self-center bg-line', className)} />;

  return (
    <div className={cn('flex items-center gap-2 py-0.5', className)}>
      {label ? <span className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">{label}</span> : null}
      <span className={cn('h-px flex-1 bg-line', label && 'max-w-[70%]')} />
    </div>
  );
}
