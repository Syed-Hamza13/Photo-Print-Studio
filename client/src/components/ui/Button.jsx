import { forwardRef } from 'react';
import { Loader } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { buttonClassName } from './Button.styles.js';
import { Tooltip } from './Tooltip.jsx';

/**
 * The single button used by every panel: upload, toolbar, export, dialogs.
 * Feature code passes props, never re-implements button chrome.
 *
 * @module components/ui/Button
 */
export const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    size = 'medium',
    icon: Icon,
    iconSide = 'left',
    loading = false,
    disabled = false,
    fullWidth = false,
    tooltip,
    active = false,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  const content = (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-pressed={active || undefined}
      className={cn(
        buttonClassName({ variant, size, fullWidth }),
        active && variant === 'secondary' && 'border-accent bg-accent-soft text-accent',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader size={size === 'large' ? 16 : 14} className="animate-spin" />
      ) : Icon && iconSide === 'left' ? (
        <Icon size={size === 'large' ? 16 : 14} />
      ) : null}
      {children != null && <span>{children}</span>}
      {Icon && iconSide === 'right' && !loading ? <Icon size={size === 'large' ? 16 : 14} /> : null}
    </button>
  );

  return tooltip ? <Tooltip label={tooltip}>{content}</Tooltip> : content;
});
