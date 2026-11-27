import { useEffect, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Plus, Trash2, Type } from 'lucide-react';
import { MEASUREMENT_LIMITS, PDF_VECTOR_FONT_FAMILIES } from '@photoprint/shared';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { useSelectionStore } from '../../../store/useSelectionStore.js';
import { DimensionField } from '../../../components/common/DimensionField.jsx';
import { Button, Checkbox, ColorPicker, Divider, PropertyField, Select } from '../../../components/ui/index.js';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { round } from '../../../engines/measurement/index.js';
import { newTextDraft } from '../services/textService.js';

/**
 * Text objects drawn on top of one photo.
 *
 * The PDF engine emits these as vector glyphs, so a name or an ID number stays
 * sharp at any print density instead of being resampled into the photo raster.
 * Positions are millimetres from the photo's top-left corner, which is exactly
 * what both the renderer and the preview assume.
 *
 * @module features/text-editor/components/TextPanel
 */
export function TextPanel({ group, selection, layout }) {
  const store = useProjectStore.getState();
  const assetId = selection?.assetId ?? group?.assetIds?.[0] ?? null;
  const edits = useProjectStore((state) => state.edits);
  const unit = useSettingsStore((state) => state.unit);
  const [presetStyle, setPresetStyle] = useState(null);

  if (!group || !assetId) {
    return (
      <EmptyState
        icon={Type}
        title="No photo selected"
        description="Pick a photograph first. Text is authored against one photo and repeats on every copy of that person."
      />
    );
  }

  const texts = edits[assetId]?.texts ?? [];
  const placement = layout?.placements.find((entry) => entry.assetId === assetId);
  const photoWidthMm = placement?.widthMm ?? group.widthMm;
  const photoHeightMm = placement?.heightMm ?? group.heightMm;
  const active = texts.find((text) => text.id === selection?.textId) ?? texts[texts.length - 1] ?? null;

  function addText(overrides = {}) {
    store.addText(assetId, newTextDraft({ widthMm: photoWidthMm, heightMm: photoHeightMm }, { ...presetStyle, ...overrides }));
    selectLast();
  }

  /** A freshly added box is the one the user means to edit. */
  function selectLast() {
    const latest = useProjectStore.getState().edits[assetId]?.texts ?? [];
    const created = latest[latest.length - 1];
    if (created) useSelectionStore.getState().selectText(group.id, assetId, created.id);
  }

  function patch(key, value, options) {
    store.updateText(assetId, active.id, { [key]: value }, options);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="xsmall" variant="primary" icon={Plus} onClick={() => addText()}>
          Add text
        </Button>
        <Button size="xsmall" onClick={() => addText({ content: group.name })}>
          Name strip
        </Button>
        <Button
          size="xsmall"
          onClick={() => addText({ content: 'ID 000000', backgroundTransparent: false, yMm: 1.5, fontSizeMm: 2.6, paddingMm: 0.6 })}
        >
          ID plate
        </Button>
      </div>

      {!texts.length ? (
        <p className="text-2xs leading-4 text-ink-faint">
          No text on {group.name} yet. Anything you add prints on all {group.quantity} copies as vector text, so it
          never looks pixelated.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {texts.map((text, index) => (
            <li key={text.id}>
              <button
                type="button"
                onClick={() => useSelectionStore.getState().selectText(group.id, assetId, text.id)}
                className={
                  active?.id === text.id
                    ? 'flex w-full items-center gap-2 rounded-control border border-accent bg-accent-soft px-2 py-1 text-left'
                    : 'flex w-full items-center gap-2 rounded-control border border-line bg-surface-muted px-2 py-1 text-left hover:border-line-strong'
                }
              >
                <span className="tabular w-4 shrink-0 text-2xs text-ink-faint">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-2xs text-ink">{text.content || '(empty text box)'}</span>
                <span className="tabular shrink-0 text-2xs text-ink-faint">{round(text.fontSizeMm, 1)} mm</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {active ? (
        <>
          <Divider label="Text box" />

          <ContentField
            key={active.id}
            value={active.content ?? ''}
            onChange={(content) => patch('content', content, { history: false })}
            onCommit={(content) => patch('content', content)}
          />

          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="X from photo left"
              valueMm={active.xMm ?? 0}
              onChangeMm={(xMm) => patch('xMm', xMm)}
              unit={unit}
              limits={{ minMm: -20, maxMm: photoWidthMm }}
            />
            <DimensionField
              label="Y from photo top"
              valueMm={active.yMm ?? 0}
              onChangeMm={(yMm) => patch('yMm', yMm)}
              unit={unit}
              limits={{ minMm: -20, maxMm: photoHeightMm }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Box width"
              valueMm={active.widthMm ?? photoWidthMm}
              onChangeMm={(widthMm) => patch('widthMm', widthMm)}
              unit={unit}
              limits={{ minMm: 2, maxMm: MEASUREMENT_LIMITS.text.maxMm }}
              hint="where the alignment applies"
            />
            <DimensionField
              label="Font size"
              valueMm={active.fontSizeMm ?? 3}
              onChangeMm={(fontSizeMm) => patch('fontSizeMm', fontSizeMm)}
              unit={unit}
              limits={MEASUREMENT_LIMITS.text}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <PropertyField
              type="select"
              label="Font"
              value={active.fontFamily ?? 'Helvetica'}
              options={PDF_VECTOR_FONT_FAMILIES}
              onChange={(fontFamily) => patch('fontFamily', fontFamily)}
              hint="built into PDF, so no font embedding"
            />
            <PropertyField
              type="tabs"
              label="Align"
              size="small"
              value={active.align ?? 'center'}
              options={[
                { value: 'left', label: 'Left', icon: AlignLeft },
                { value: 'center', label: 'Center', icon: AlignCenter },
                { value: 'right', label: 'Right', icon: AlignRight },
              ]}
              onChange={(align) => patch('align', align)}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Checkbox label="Bold" checked={Boolean(active.bold)} onChange={(bold) => patch('bold', bold)} />
            <Checkbox label="Italic" checked={Boolean(active.italic)} onChange={(italic) => patch('italic', italic)} />
            <Checkbox label="Underline" checked={Boolean(active.underline)} onChange={(underline) => patch('underline', underline)} />
          </div>

          <div className="grid grid-cols-2 items-end gap-2">
            <ColorPicker
              label="Text colour"
              value={active.color ?? '#000000'}
              onChange={(color) => patch('color', color)}
            />
            <AngleField
              key={`${active.id}-rot`}
              value={active.rotationDeg ?? 0}
              onChange={(rotationDeg) => patch('rotationDeg', rotationDeg, { history: false })}
              onCommit={(rotationDeg) => patch('rotationDeg', rotationDeg)}
            />
          </div>

          <Checkbox
            label="Plate behind text"
            description="A filled rectangle under the lines keeps names readable over a busy background."
            checked={!active.backgroundTransparent}
            onChange={(backgroundTransparent) => patch('backgroundTransparent', !backgroundTransparent)}
          />
          {!active.backgroundTransparent ? (
            <div className="grid grid-cols-2 items-end gap-2">
              <ColorPicker
                label="Plate colour"
                value={active.backgroundColor ?? '#ffffff'}
                onChange={(backgroundColor) => patch('backgroundColor', backgroundColor)}
              />
              <DimensionField
                label="Plate padding"
                valueMm={active.paddingMm ?? 0.4}
                onChangeMm={(paddingMm) => patch('paddingMm', paddingMm)}
                unit={unit}
                limits={MEASUREMENT_LIMITS.border}
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              store.removeText(assetId, active.id);
              useSelectionStore.getState().selectPhoto(group.id, assetId);
            }}
            className="flex items-center gap-1.5 self-start text-2xs text-danger hover:underline"
          >
            <Trash2 size={13} /> Delete this text box
          </button>
        </>
      ) : null}

      <Divider label="Style for new boxes" />
      <Select
        size="small"
        value={presetStyle ? JSON.stringify(presetStyle) : ''}
        placeholder="Photo default"
        options={PRESET_STYLES.map((entry) => ({ value: JSON.stringify(entry.style), label: entry.label }))}
        onChange={(value) => setPresetStyle(value ? JSON.parse(value) : null)}
        hint="Applied when you press Add text or Name strip."
      />
    </div>
  );
}

/**
 * Multi-line content held locally so typing produces one undo step, not one per
 * character.
 */
function ContentField({ value, onChange, onCommit }) {
  const [text, setText] = useState(value);

  useEffect(() => setText(value), [value]);

  return (
    <label className="flex flex-col gap-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">Content</span>
      <textarea
        value={text}
        rows={2}
        aria-label="Text content"
        onChange={(event) => {
          setText(event.target.value);
          onChange(event.target.value);
        }}
        onBlur={() => onCommit(text)}
        className="w-full resize-y rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink outline-none focus:border-accent"
      />
    </label>
  );
}

function AngleField({ value, onChange, onCommit }) {
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  return (
    <label className="flex flex-col gap-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-ink-muted">Rotation</span>
      <input
        type="number"
        min={-180}
        max={180}
        step={1}
        value={text}
        aria-label="Text rotation in degrees"
        onChange={(event) => {
          setText(event.target.value);
          onChange(clampAngle(Number(event.target.value)));
        }}
        onBlur={() => onCommit(clampAngle(Number(text) || 0))}
        className="h-7 w-full rounded-control border border-line bg-surface px-2 text-xs text-ink outline-none focus:border-accent"
      />
      <span className="text-2xs text-ink-faint">degrees, around the box centre</span>
    </label>
  );
}

function clampAngle(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-180, Math.min(180, value));
}

const PRESET_STYLES = [
  { label: 'Name under photo', style: { fontSizeMm: 3, bold: true, align: 'center' } },
  { label: 'Small caption, left', style: { fontSizeMm: 2.2, bold: false, align: 'left' } },
  { label: 'Stamped ID plate', style: { fontSizeMm: 2.6, bold: true, backgroundTransparent: false, paddingMm: 0.6 } },
];
