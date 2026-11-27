/**
 * Style maps for {@link Button}. Kept separate so a variant change is a
 * one-file edit and the component stays presentational.
 *
 * @module components/ui/Button.styles
 */

export const BUTTON_VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-strong active:bg-accent-strong shadow-sm',
  secondary: 'bg-surface text-ink border border-line hover:bg-surface-muted active:border-line-strong',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-sunken hover:text-ink',
  subtle: 'bg-surface-sunken text-ink hover:bg-line',
  danger: 'bg-danger text-white hover:brightness-110 active:brightness-95 shadow-sm',
  success: 'bg-success text-white hover:brightness-110 active:brightness-95 shadow-sm',
};

export const BUTTON_SIZES = {
  xsmall: 'h-6 px-2 text-2xs gap-1 rounded-[5px]',
  small: 'h-7 px-2.5 text-xs gap-1.5 rounded-control',
  medium: 'h-8 px-3 text-xs gap-2 rounded-control',
  large: 'h-10 px-4 text-sm gap-2 rounded-panel',
};

export const BUTTON_BASE =
  'inline-flex items-center justify-center font-medium select-none whitespace-nowrap transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
  'disabled:opacity-45 disabled:pointer-events-none';

/** @returns {string} */
export function buttonClassName({ variant = 'secondary', size = 'medium', fullWidth = false }) {
  return [
    BUTTON_BASE,
    BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.secondary,
    BUTTON_SIZES[size] ?? BUTTON_SIZES.medium,
    fullWidth ? 'w-full' : '',
  ].join(' ');
}
