import { CircleCheck, Info, Loader, TriangleAlert, X, CircleAlert } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore.js';
import { cn } from '../../utils/cn.js';
import { IconButton } from '../ui/IconButton.jsx';

const KIND_STYLE = {
  info: { icon: Info, ring: 'border-line', tone: 'text-ink-muted' },
  success: { icon: CircleCheck, ring: 'border-success/35', tone: 'text-success' },
  warning: { icon: TriangleAlert, ring: 'border-warning/40', tone: 'text-warning' },
  error: { icon: CircleAlert, ring: 'border-danger/40', tone: 'text-danger' },
};

/**
 * Notification stack driven by {@link useToastStore}. Long operations pass a
 * `timeout: null` id and update `progress` so the user sees work happening.
 *
 * @module components/feedback/ToastStack
 */
export function ToastStack({ className }) {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  if (!toasts.length) return null;

  return (
    <div className={cn('pointer-events-none fixed bottom-11 right-3 z-50 flex w-[19rem] flex-col gap-2', className)}>
      {toasts.map((toast) => {
        const style = KIND_STYLE[toast.kind] ?? KIND_STYLE.info;
        const Icon = toast.progress != null && toast.progress < 1 ? Loader : style.icon;

        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto rounded-panel border bg-surface px-3 py-2 shadow-lg',
              style.ring,
            )}
          >
            <div className="flex items-start gap-2">
              <Icon size={15} className={cn('mt-0.5 shrink-0', style.tone, Icon === Loader && 'animate-spin')} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium leading-4 text-ink">{toast.message}</p>
                {toast.detail ? <p className="mt-0.5 break-words text-2xs leading-4 text-ink-muted">{toast.detail}</p> : null}
              </div>
              <IconButton icon={X} size="small" label="Dismiss" onClick={() => dismiss(toast.id)} className="size-4" />
            </div>
            {toast.progress != null ? (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-sunken">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${Math.round(Math.min(1, Math.max(0, toast.progress)) * 100)}%` }}
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
