// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RightSidebar } from '../layout/RightSidebar.jsx';
import { StepNav } from '../layout/StepNav.jsx';
import { PaperPanel } from '../../features/paper-settings/components/PaperPanel.jsx';
import { UploadStep } from '../../features/upload/components/UploadStep.jsx';
import { useEditorStore } from '../../store/useEditorStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';

/**
 * The wizard's two promises: a step cannot be entered before there is anything to
 * do there, and the properties panel only offers the controls that belong to the
 * step the user is standing on.
 *
 * Neither check touches measurement math — the screens are navigation, so these
 * tests only have to prove the navigation cannot strand or mislead a user.
 */

const LAYOUT = Object.freeze({
  pages: [{ index: 0, placements: [] }],
  placements: [],
  pageCount: 1,
  requestedCount: 0,
  area: { widthMm: 190, heightMm: 277 },
  page: { widthMm: 210, heightMm: 297 },
  issues: [],
});

beforeEach(() => {
  useProjectStore.getState().newProject('Wizard test');
  useEditorStore.setState({ step: 'upload', activeGroupId: null });
});

afterEach(() => {
  cleanup();
  useProjectStore.getState().newProject();
  useEditorStore.setState({ step: 'upload', activeGroupId: null });
});

describe('StepNav', () => {
  it('locks steps 2 and 3 until a photo group exists', () => {
    render(<StepNav step="upload" onStep={vi.fn()} canEdit={false} canGrid={false} />);

    expect(screen.getByRole('button', { name: '2. Edit photos' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '3. Grid & export' })).toBeDisabled();
    // The current step is where the user already is, so it is not clickable either.
    expect(screen.getByRole('button', { name: '1. Upload photos' })).toBeDisabled();
  });

  it('marks the current step and walks forward only when the step is reachable', () => {
    const onStep = vi.fn();
    render(<StepNav step="upload" onStep={onStep} canEdit canGrid />);

    expect(screen.getByRole('button', { name: '1. Upload photos' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: 'Continue to Edit photos' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Edit photos' }));
    expect(onStep).toHaveBeenCalledWith('edit');

    fireEvent.click(screen.getByRole('button', { name: '3. Grid & export' }));
    expect(onStep).toHaveBeenCalledWith('grid');
  });

  it('ends the last step on the export dialog instead of a dead Next button', () => {
    const onFinish = vi.fn();
    const { rerender } = render(
      <StepNav step="grid" onStep={vi.fn()} canEdit canGrid canFinish={false} onFinish={onFinish} />,
    );

    const exportButton = screen.getByRole('button', { name: 'Export PDF' });
    expect(exportButton).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeDisabled();

    rerender(<StepNav step="grid" onStep={vi.fn()} canEdit canGrid canFinish onFinish={onFinish} />);
    fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
    expect(onFinish).toHaveBeenCalledOnce();
  });
});

describe('RightSidebar', () => {
  it('offers the photo controls while editing and the sheet controls while arranging', () => {
    const groupId = useProjectStore.getState().addGroup({ quantity: 4 });
    useEditorStore.setState({ activeGroupId: groupId });

    const { rerender } = render(<RightSidebar layout={LAYOUT} step="edit" />);
    expect(screen.getByRole('tab', { name: 'Photo' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Sheet' })).not.toBeInTheDocument();

    rerender(<RightSidebar layout={LAYOUT} step="grid" />);
    expect(screen.getByRole('tab', { name: 'Sheet' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Photo' })).not.toBeInTheDocument();
  });

  it('shows how many copies fit on one sheet at the current margins and gaps', () => {
    useProjectStore.getState().newProject('Capacity');
    useProjectStore.getState().addGroup({
      quantity: 4,
      widthMm: 35,
      heightMm: 45,
      assetIds: [],
    });

    const layout = {
      ...LAYOUT,
      requestedCount: 4,
      pageCount: 1,
      placements: [{ groupId: useProjectStore.getState().groups[0].id, footprintWidthMm: 35, footprintHeightMm: 45 }],
    };

    render(<RightSidebar layout={layout} step="grid" />);

    // Printable area 190 x 277 mm (A4 with 10 mm margins), 35 x 45 mm cells and the
    // default 2 mm gaps: floor(192/37) = 5 across, floor(279/47) = 5 down.
    expect(screen.getByText('5 x 5 = 25')).toBeInTheDocument();
    expect(
      screen.getByText(/At 10 mm margins with 2 mm gaps, 35 mm x 45 mm photos need 1 page for 4 copies/),
    ).toBeInTheDocument();
    // Six rows need 6 x 47 - 2 = 280 mm, so 3 mm more than the sheet has — 1.5 mm
    // off the top and 1.5 mm off the bottom.
    expect(
      screen.getByText(/One more row needs 3 mm of extra room: take 1\.5 mm off each top and bottom margin\./),
    ).toBeInTheDocument();
  });
});

describe('UploadStep', () => {
  it('shows one card per photo with the size, copies and DPI it will print at', () => {
    useProjectStore.getState().newProject('Cards');
    useProjectStore.getState().addAsset({ id: 'asset-1', name: 'IMG-20260702-WA0008.jpg', widthPx: 1600, heightPx: 793 });
    useProjectStore.getState().addGroup({
      quantity: 30,
      widthMm: 35,
      heightMm: 45,
      assetIds: ['asset-1'],
    });

    const onRemove = vi.fn();
    render(<UploadStep onRemove={onRemove} onContinue={vi.fn()} onEdit={vi.fn()} />);

    expect(screen.getByText('IMG-20260702-WA0008.jpg')).toBeInTheDocument();
    expect(screen.getByText('1600 x 793 px')).toBeInTheDocument();
    expect(screen.getByText('35 mm x 45 mm · 30 copies')).toBeInTheDocument();
    // 1600 px across a 35 mm print is 1600 / 35 x 25.4 DPI.
    expect(screen.getByText('~1161 DPI at this size')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue to editing' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemove).toHaveBeenCalledWith('asset-1');
  });

  it('does not crash on a photo whose bytes the registry never got', () => {
    useProjectStore.getState().newProject('Orphan');
    useProjectStore.getState().addAsset({ id: 'asset-ghost', name: 'restored.jpg', widthPx: 900, heightPx: 1200 });

    render(<UploadStep onRemove={vi.fn()} onContinue={vi.fn()} onEdit={vi.fn()} />);

    expect(screen.getByText('restored.jpg')).toBeInTheDocument();
    expect(screen.getByText('gone')).toBeInTheDocument();
    expect(screen.getByText('Not on the sheet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Continue to editing' })).toBeDisabled();
  });
});

describe('PaperPanel', () => {
  it('carries a real preset id in every option so the sheet size actually changes', () => {
    render(<PaperPanel layout={LAYOUT} />);

    const select = screen.getByRole('combobox', { name: 'Paper preset' });
    const values = Array.from(select.options).map((option) => option.value);

    // Options keyed on a missing `value` all collapse to "", which is both the
    // duplicate-key React warning and a preset that silently does nothing.
    expect(new Set(values).size).toBe(values.length);
    expect(values).toContain('A3');

    fireEvent.change(select, { target: { value: 'A3' } });

    expect(useProjectStore.getState().paper.presetId).toBe('A3');
    expect(useProjectStore.getState().paper.widthMm).toBe(297);
    expect(useProjectStore.getState().paper.heightMm).toBe(420);
  });
});
