import { CircleAlert, TriangleAlert } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const SEVERITY = {
  error: { icon: CircleAlert, tone: 'text-danger', edge: 'border-l-danger' },
  warning: { icon: TriangleAlert, tone: 'text-warning', edge: 'border-l-warning' },
  info: { icon: TriangleAlert, tone: 'text-ink-muted', edge: 'border-l-line-strong' },
};

/**
 * Renders layout/export issues. Errors block export; warnings only inform, which
 * matches "show a warning, never silently upscale".
 *
 * @module components/feedback/IssueList
 */
export function IssueList({ issues = [], className, emptyLabel = 'No problems detected. Layout is print-ready.' }) {
  if (!issues.length) {
    return <p className={cn('text-2xs text-ink-muted', className)}>{emptyLabel}</p>;
  }

  return (
    <ul className={cn('flex flex-col gap-1.5', className)}>
      {issues.map((issue, index) => {
        const style = SEVERITY[issue.severity] ?? SEVERITY.info;
        const Icon = style.icon;

        return (
          <li
            key={`${issue.code}-${issue.groupId ?? ''}-${index}`}
            className={cn('flex items-start gap-2 rounded-control border border-line border-l-2 bg-surface px-2 py-1.5', style.edge)}
          >
            <Icon size={13} className={cn('mt-0.5 shrink-0', style.tone)} />
            <span className="text-2xs leading-4 text-ink">{issue.message}</span>
          </li>
        );
      })}
    </ul>
  );
}
