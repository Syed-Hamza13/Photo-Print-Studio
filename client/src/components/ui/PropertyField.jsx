import { cn } from '../../utils/cn.js';
import { NumberInput } from './NumberInput.jsx';
import { Slider } from './Slider.jsx';
import { Select } from './Select.jsx';
import { Toggle } from './Toggle.jsx';
import { Checkbox } from './Checkbox.jsx';
import { ColorPicker } from './ColorPicker.jsx';
import { Input } from './Input.jsx';
import { Tabs } from './Tabs.jsx';

/**
 * One labelled control for every property row, so panels stay declarative:
 * `<PropertyField type="slider" ... />`. Validation and calculations belong to
 * the feature that owns the value, not to this component.
 *
 * @module components/ui/PropertyField
 */
export function PropertyField({
  type = 'number',
  label,
  hint,
  disabled,
  invalid,
  className,
  children,
  ...controlProps
}) {
  if (type === 'group') {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <div className="flex items-center justify-between">
          <span className="text-2xs font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
          {hint ? <span className="text-2xs text-ink-faint">{hint}</span> : null}
        </div>
        <div className={cn('flex flex-col gap-2 rounded-control border border-line bg-surface-muted p-2', controlProps.groupClassName)}>
          {children}
        </div>
      </div>
    );
  }

  if (type === 'custom') {
    return (
      <div className={cn('flex flex-col gap-1', className)}>
        {label ? <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">{label}</span> : null}
        {children}
        {hint ? <span className="text-2xs text-ink-faint">{hint}</span> : null}
      </div>
    );
  }

  /** `Tabs` renders no label of its own, so the wrapper supplies it. */
  const needsExternalLabel = type === 'tabs';

  /** Every other control owns its label markup; hiding it would leave the field unnamed. */
  const labelled = needsExternalLabel ? {} : { label };
  const body = {
    number: <NumberInput disabled={disabled} invalid={invalid} {...labelled} {...controlProps} />,
    slider: <Slider disabled={disabled} {...labelled} {...controlProps} />,
    select: <Select disabled={disabled} {...labelled} {...controlProps} />,
    toggle: <Toggle disabled={disabled} {...labelled} {...controlProps} />,
    checkbox: <Checkbox disabled={disabled} {...labelled} {...controlProps} />,
    color: <ColorPicker disabled={disabled} {...labelled} {...controlProps} />,
    text: <Input disabled={disabled} invalid={invalid} {...labelled} {...controlProps} />,
    tabs: <Tabs {...controlProps} />,
  }[type];

  if (!body) return null;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {needsExternalLabel && label ? (
        <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">{label}</span>
      ) : null}
      {body}
      {hint ? <span className="text-2xs text-ink-faint">{hint}</span> : null}
    </div>
  );
}
