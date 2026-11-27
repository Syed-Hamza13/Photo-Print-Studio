// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDITOR_TOOLS } from '../../config/editorConfig.js';
import { LeftSidebar } from '../layout/LeftSidebar.jsx';
import { DimensionField } from '../common/DimensionField.jsx';
import { Button } from '../ui/Button.jsx';
import { PropertyField } from '../ui/PropertyField.jsx';
import { Slider } from '../ui/Slider.jsx';

/**
 * The contracts the panels depend on, checked where they are actually enforced.
 *
 * `DimensionField` is the one place a person can type a size, so its unit handling
 * is the front line of the mm-first rule. `Slider` and `Button` carry the two
 * interaction promises the rest of the UI assumes: one undo step per drag, and a
 * control that cannot be pressed while it is busy. `PropertyField` proves the label
 * reaches the control it wraps, and `LeftSidebar` that the tool registry hands React
 * components, not strings — a string renders as an unknown tag and the rail silently
 * loses every icon.
 */

afterEach(cleanup);

describe('DimensionField', () => {
  it('displays millimetres in the requested unit without changing the stored value', () => {
    const onChangeMm = vi.fn();
    render(<DimensionField label="Width" valueMm={35} onChangeMm={onChangeMm} unit="in" />);

    expect(screen.getByRole('textbox')).toHaveValue('1.378');
    expect(onChangeMm).not.toHaveBeenCalled();
  });

  it('converts an inch entry back to exact millimetres', () => {
    const onChangeMm = vi.fn();
    render(<DimensionField label="Width" valueMm={35} onChangeMm={onChangeMm} unit="in" />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '2' } });
    expect(onChangeMm).toHaveBeenCalledWith(50.8);
  });

  it('says why an out-of-range size is rejected', () => {
    render(<DimensionField label="Width" valueMm={4} onChangeMm={() => {}} unit="mm" />);

    expect(screen.getByText('Must be between 5 mm and 500 mm.')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Slider', () => {
  it('reports every step of a drag but commits the undoable value only on release', () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(<Slider label="Brightness" value={0} defaultValue={0} min={-100} max={100} onChange={onChange} onCommit={onCommit} />);

    const range = screen.getByRole('slider', { name: 'Brightness' });
    fireEvent.change(range, { target: { value: '40' } });

    expect(onChange).toHaveBeenCalledWith(40);
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.pointerUp(range, { target: { value: '40' } });
    expect(onCommit).toHaveBeenCalledWith(40);
  });

  it('offers a reset only when the value differs from its default', () => {
    const onReset = vi.fn();
    const { rerender } = render(
      <Slider label="Contrast" value={0} defaultValue={0} min={-100} max={100} onChange={() => {}} onReset={onReset} />,
    );
    expect(screen.queryByRole('button', { name: 'Reset Contrast' })).not.toBeInTheDocument();

    rerender(
      <Slider label="Contrast" value={35} defaultValue={0} min={-100} max={100} onChange={() => {}} onReset={onReset} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reset Contrast' }));
    expect(onReset).toHaveBeenCalledOnce();
  });
});

describe('LeftSidebar tool rail', () => {
  it('renders a real icon component for every tool, never an unknown tag', () => {
    render(<LeftSidebar layout={{ placements: [] }} />);

    const rail = screen.getByRole('navigation', { name: 'Editing tools' });

    expect(rail.querySelectorAll('svg')).toHaveLength(EDITOR_TOOLS.length);
    expect(document.querySelector('mousepointer2')).toBeNull();
  });
});

const TABS = [
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
];

describe('PropertyField', () => {
  it('gives every wrapped control its label instead of swallowing it', () => {
    render(
      <div>
        <PropertyField type="checkbox" label="Crop marks" description="Vector marks for trimming." />
        <PropertyField type="text" label="Group name" value="Portrait" onChange={() => {}} />
        <PropertyField type="tabs" label="Orientation" value="portrait" options={TABS} onChange={() => {}} />
      </div>,
    );

    // A control that never receives `label` renders an anonymous row, which is what
    // every panel using PropertyField looked like until this contract existed.
    expect(screen.getByRole('checkbox', { name: /^Crop marks/ })).toBeInTheDocument();
    expect(screen.getByText('Vector marks for trimming.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Group name' })).toBeInTheDocument();
    expect(screen.getByText('Orientation')).toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });
});

describe('Button', () => {
  it('cannot be pressed while it is working', () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Export PDF
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Export PDF' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
