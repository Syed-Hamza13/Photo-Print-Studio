import { useEffect, useState } from 'react';
import { cn } from '../../utils/cn.js';

/** Small, honest palette — print work uses black, white and a few accents. */
export const SWATCHES = Object.freeze([
  '#000000',
  '#ffffff',
  '#f3f4f6',
  '#1f6feb',
  '#157f3d',
  '#d9822b',
  '#b42318',
  '#6b3fa0',
]);

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Colour control: native picker for exact picking, hex field for typed values,
 * swatches for the common print colours. Transparent is expressed separately by
 * the caller, because a colour input cannot represent it.
 *
 * @module components/ui/ColorPicker
 */
export function ColorPicker({ value = '#000000', onChange, label, showHex = true, disabled = false, className }) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  const valid = HEX.test(text);

  return (
    <div className={cn('flex flex-col gap-1.5', disabled && 'opacity-55', className)}>
      {label ? <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">{label}</span> : null}
      <div className="flex items-center gap-1.5">
        <span
          className="relative size-7 shrink-0 overflow-hidden rounded-control border border-line"
          style={{ background: valid ? text : value }}
        >
          <input
            type="color"
            value={valid ? normalise(text) : value}
            disabled={disabled}
            aria-label={label ? `${label} colour picker` : 'Colour picker'}
            onChange={(event) => {
              setText(event.target.value);
              onChange?.(event.target.value);
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </span>
        {showHex ? (
          <input
            type="text"
            value={text}
            disabled={disabled}
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              if (HEX.test(event.target.value)) onChange?.(event.target.value.toLowerCase());
            }}
            onBlur={() => setText(value)}
            className={cn(
              'h-7 w-full min-w-0 rounded-control border bg-surface px-2 text-xs uppercase outline-none',
              valid ? 'border-line focus:border-accent' : 'border-danger',
            )}
          />
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            disabled={disabled}
            aria-label={`Use ${swatch}`}
            onClick={() => {
              setText(swatch);
              onChange?.(swatch);
            }}
            className={cn(
              'size-4 rounded-[4px] border transition-transform hover:scale-110',
              (value ?? '').toLowerCase() === swatch ? 'border-accent ring-1 ring-accent' : 'border-line-strong',
            )}
            style={{ background: swatch }}
          />
        ))}
      </div>
    </div>
  );
}

function normalise(hex) {
  return hex.length === 4
    ? `#${hex
        .slice(1)
        .split('')
        .map((char) => char + char)
        .join('')}`
    : hex;
}
