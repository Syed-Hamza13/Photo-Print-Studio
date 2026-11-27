import { cn } from '../../utils/cn.js';

/**
 * @module components/feedback/EmptyState
 */
export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 rounded-panel border border-dashed border-line-strong bg-surface-muted px-4 py-6 text-center', className)}>
      {Icon ? <Icon size={20} className="text-ink-faint" /> : null}
      <p className="text-xs font-medium text-ink">{title}</p>
      {description ? <p className="max-w-[26rem] text-2xs leading-4 text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
