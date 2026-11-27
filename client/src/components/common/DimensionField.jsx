import { MEASUREMENT_LIMITS } from '@photoprint/shared';
import { convertLength, formatLength } from '../../engines/measurement/index.js';
import { NumberInput } from '../ui/NumberInput.jsx';

const STEP_BY_UNIT = Object.freeze({ mm: 0.5, cm: 0.1, in: 0.01, px: 1 });
const PRECISION_BY_UNIT = Object.freeze({ mm: 2, cm: 3, in: 4, px: 0 });

/**
 * Physical dimension input. Internally everything is millimetres; this component
 * only converts for display and entry, using the measurement engine. It never
 * treats screen pixels or image pixels as a print size.
 *
 * @module components/common/DimensionField
 */
export function DimensionField({
  label,
  valueMm,
  onChangeMm,
  unit = 'mm',
  dpi = 300,
  limits = MEASUREMENT_LIMITS.photo,
  size = 'medium',
  disabled = false,
  className,
}) {
  const minMm = limits?.minMm ?? 0;
  const maxMm = limits?.maxMm ?? Infinity;
  const outOfRange = !(valueMm >= minMm && valueMm <= maxMm);
  const context = { dpi };

  return (
    <div className={className}>
      <NumberInput
        size={size}
        disabled={disabled}
        invalid={outOfRange}
        label={label}
        unit={unit}
        step={STEP_BY_UNIT[unit] ?? 1}
        precision={PRECISION_BY_UNIT[unit] ?? 2}
        value={Number(fromMm(valueMm, unit, context).toFixed(4))}
        min={Number(fromMm(minMm, unit, context).toFixed(4))}
        max={Number(fromMm(maxMm, unit, context).toFixed(4))}
        onChange={(raw) => {
          if (raw == null) return;
          onChangeMm(toMm(raw, unit, context));
        }}
      />
      {outOfRange ? (
        <p className="mt-1 text-2xs text-danger">
          Must be between {formatLength(minMm, unit, context)} and {formatLength(maxMm, unit, context)}.
        </p>
      ) : null}
    </div>
  );
}

/** `toMm`/`fromMm` keep the mm-first contract explicit at the component edge. */
function toMm(value, unit, context) {
  return convertLength(value, unit, 'mm', context);
}

function fromMm(value, unit, context) {
  return convertLength(value, 'mm', unit, context);
}
