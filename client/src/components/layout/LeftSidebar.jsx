import { useEffect, useState } from 'react';
import {
  Copy,
  GripVertical,
  Images,
  Lock,
  Plus,
  Trash2,
  Unlock,
  UserRound,
} from 'lucide-react';
import { ARRANGEMENT_MODE_OPTIONS } from '@photoprint/shared';
import { EDITOR_TOOLS } from '../../config/editorConfig.js';
import { useEditorStore } from '../../store/useEditorStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useSelectionStore } from '../../store/useSelectionStore.js';
import { useSettingsStore } from '../../store/useSettingsStore.js';
import { getAssetUrl } from '../../engines/image/assetRegistry.js';
import { aspectRatioLabel, formatLength } from '../../engines/measurement/index.js';
import { Button, Divider, IconButton, NumberInput, Select, Tooltip } from '../ui/index.js';
import { EmptyState } from '../feedback/EmptyState.jsx';
import { cn } from '../../utils/cn.js';

/**
 * Left sidebar: the tool rail plus the photo-group library.
 *
 * A group is one person's set — its own print size, copy count and source
 * photos. Groups are ordered top to bottom, which is the order the layout
 * engine fills the sheet.
 *
 * @module components/layout/LeftSidebar
 */
export function LeftSidebar({ layout, onUpload, onOpenCrop, onAddText, onAddGroup }) {
  const activeTool = useEditorStore((state) => state.activeTool);
  const setTool = useEditorStore((state) => state.setTool);
  const activeGroupId = useEditorStore((state) => state.activeGroupId);
  const setActiveGroup = useEditorStore((state) => state.setActiveGroup);
  const groups = useProjectStore((state) => state.groups);
  const assets = useProjectStore((state) => state.assets);
  const unit = useSettingsStore((state) => state.unit);
  const arrangementMode = useProjectStore((state) => state.arrangementMode);
  const setArrangementMode = useProjectStore((state) => state.setArrangementMode);
  const store = useProjectStore.getState();

  const [dragIndex, setDragIndex] = useState(null);

  return (
    <aside className="flex w-[16.5rem] shrink-0 flex-col border-r border-line bg-surface">
      <nav className="flex flex-wrap gap-1 border-b border-line p-2" aria-label="Editing tools">
        {EDITOR_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const needsSelection = tool.id !== 'select' && tool.id !== 'layers';

          return (
            <Tooltip key={tool.id} label={needsSelection && !activeGroupId ? `${tool.label} — pick a photo group first` : tool.description} shortcut={tool.shortcut} side="right">
              <button
                type="button"
                aria-pressed={activeTool === tool.id}
                disabled={needsSelection && !groups.length}
                onClick={() => {
                  setTool(tool.id);
                  if (tool.id === 'text' && activeGroupId) onAddText?.();
                  if (tool.id === 'crop' && activeGroupId) onOpenCrop?.();
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-control border transition-colors',
                  'disabled:pointer-events-none disabled:opacity-40',
                  activeTool === tool.id
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink',
                )}
              >
                <Icon size={15} />
              </button>
            </Tooltip>
          );
        })}
      </nav>

      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2.5">
        <span className="text-2xs font-semibold uppercase tracking-wide text-ink-muted">
          Photo groups · {groups.length}
        </span>
        <IconButton icon={Plus} size="small" label="Add an empty photo group" onClick={onAddGroup} />
      </div>

      <div className="px-3 pb-2">
        <Select
          size="small"
          label="Arrangement"
          value={arrangementMode}
          options={ARRANGEMENT_MODE_OPTIONS}
          onChange={setArrangementMode}
        />
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-3">
        {!groups.length ? (
          <EmptyState
            className="mx-1"
            icon={Images}
            title="No groups yet"
            description="Upload a photo, or add a group and pick its source later."
            action={
              <div className="flex gap-1.5">
                <Button size="xsmall" variant="primary" icon={Plus} onClick={onAddGroup}>
                  New group
                </Button>
                <Button size="xsmall" onClick={onUpload}>
                  Upload
                </Button>
              </div>
            }
          />
        ) : null}

        <ul className="flex flex-col gap-1.5">
          {groups.map((group, index) => {
            const placed = layout.placements.filter((placement) => placement.groupId === group.id).length;
            const active = group.id === activeGroupId;

            return (
              <li
                key={group.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragIndex != null && dragIndex !== index) store.reorderGroup(dragIndex, index);
                  setDragIndex(null);
                }}
                className={cn(
                  'rounded-panel border bg-surface-muted p-2 transition-colors',
                  active ? 'border-accent' : 'border-line hover:border-line-strong',
                  !group.enabled && 'opacity-60',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className="cursor-grab text-ink-faint" title="Drag to change fill order">
                    <GripVertical size={13} />
                  </span>
                  <GroupNameInput groupId={group.id} name={group.name} />
                  <Tooltip label={group.enabled ? 'Include in layout' : 'Excluded from layout'} side="left">
                    <button
                      type="button"
                      onClick={() => store.toggleGroup(group.id)}
                      className={cn('text-2xs', group.enabled ? 'text-success' : 'text-ink-faint')}
                      aria-pressed={group.enabled}
                    >
                      {group.enabled ? <Unlock size={13} /> : <Lock size={13} />}
                    </button>
                  </Tooltip>
                </div>

                <div className="mt-1.5 flex items-center gap-1.5">
                  <NumberInput
                    size="small"
                    className="w-[4.6rem]"
                    label="Copies"
                    value={group.quantity}
                    min={1}
                    max={200}
                    step={1}
                    precision={0}
                    onChange={(value) => store.updateGroup(group.id, { quantity: value }, { history: false })}
                  />
                  <span className="flex items-center gap-1 text-2xs text-ink-muted">
                    <UserRound size={12} />
                    {group.assetIds.length} source{group.assetIds.length === 1 ? '' : 's'}
                  </span>
                  <span className="tabular ml-auto text-2xs text-ink-faint">
                    {placed}/{group.quantity} placed
                  </span>
                </div>

                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="tabular rounded-[5px] border border-line bg-surface px-1.5 py-0.5 text-2xs text-ink">
                    {formatLength(group.widthMm, unit, { decimals: 1 })} x {formatLength(group.heightMm, unit, { decimals: 1 })}
                  </span>
                  <span className="text-2xs text-ink-faint">{aspectRatioLabel(group.widthMm, group.heightMm)}</span>
                  <div className="ml-auto flex items-center gap-0.5">
                    <Tooltip label="Open crop & transform" side="left">
                      <IconButton
                        icon={Images}
                        size="small"
                        onClick={() => {
                          setActiveGroup(group.id);
                          setTool('crop');
                          onOpenCrop?.(group.id);
                        }}
                      />
                    </Tooltip>
                    <IconButton icon={Copy} size="small" label="Duplicate group" onClick={() => store.duplicateGroup(group.id)} />
                    <IconButton icon={Trash2} size="small" variant="danger" label="Delete group" onClick={() => store.removeGroup(group.id)} />
                  </div>
                </div>

                {group.assetIds.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {group.assetIds.map((assetId, slot) => (
                      <button
                        key={assetId}
                        type="button"
                        onClick={() => {
                          setActiveGroup(group.id);
                          useSelectionStore.getState().selectPhoto(group.id, assetId, slot);
                        }}
                        title={assets[assetId]?.name ?? assetId}
                        className="relative size-9 overflow-hidden rounded-[5px] border border-line bg-surface"
                      >
                        {getAssetUrl(assetId) ? (
                          <img src={getAssetUrl(assetId)} alt={assets[assetId]?.name ?? 'photo'} className="size-full object-cover" />
                        ) : (
                          <span className="flex size-full items-center justify-center text-[9px] text-ink-faint">gone</span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-2xs text-ink-faint">No source photo — add one by dragging a file onto this group.</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <Divider className="px-3" />
      <p className="px-3 pb-2 text-2xs leading-4 text-ink-faint">
        Each group prints at its own size. The engine fills the sheet in the order above — drag to reorder.
      </p>
    </aside>
  );
}

/**
 * Group name field. Editing is local so a rename becomes one undo step on blur
 * rather than one per keystroke.
 */
function GroupNameInput({ groupId, name }) {
  const [text, setText] = useState(name);

  useEffect(() => setText(name), [name]);

  function commit() {
    const trimmed = text.trim();
    if (!trimmed) {
      setText(name);
      return;
    }
    if (trimmed !== name) useProjectStore.getState().updateGroup(groupId, { name: trimmed });
  }

  return (
    <input
      value={text}
      aria-label="Group name"
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setText(name);
          event.currentTarget.blur();
        }
      }}
      className="min-w-0 flex-1 truncate bg-transparent text-xs font-medium text-ink outline-none focus:underline"
    />
  );
}
