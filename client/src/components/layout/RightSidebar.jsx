import { useState } from 'react';
import { Images, Layers, Square, Type } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useSelectionStore } from '../../store/useSelectionStore.js';
import { useEditorStore } from '../../store/useEditorStore.js';
import { PaperPanel } from '../../features/paper-settings/components/PaperPanel.jsx';
import { GroupPanel } from '../../features/photo-groups/components/GroupPanel.jsx';
import { PhotoPanel } from '../../features/image-editing/components/PhotoPanel.jsx';
import { TextPanel } from '../../features/text-editor/components/TextPanel.jsx';
import { Tabs } from '../ui/index.js';

const TABS = Object.freeze([
  { value: 'sheet', label: 'Sheet', icon: Square },
  { value: 'group', label: 'Group', icon: Layers },
  { value: 'photo', label: 'Photo', icon: Images },
  { value: 'text', label: 'Text', icon: Type },
]);

/** Which properties are worth showing on each step of the wizard. */
const TABS_BY_STEP = Object.freeze({
  edit: ['group', 'photo', 'text'],
  grid: ['sheet', 'group'],
});

/**
 * Right sidebar: contextual properties.
 *
 * Which tab is useful depends on the selection, so the panel follows selection
 * unless the user pins a tab. Every control writes to the project store, which is
 * what makes undo work across panels.
 *
 * The wizard step narrows the tabs: paper and spacing belong to the grid step,
 * crop and colour to the editing step. `App` remounts this component per step so a
 * tab pinned on one step cannot leak into the next.
 *
 * @module components/layout/RightSidebar
 */
export function RightSidebar({ layout, onOpenCrop, step = 'grid' }) {
  const allowed = TABS_BY_STEP[step] ?? TABS.map((tab) => tab.value);
  const options = TABS.filter((tab) => allowed.includes(tab.value));
  const [pinned, setPinned] = useState(null);
  const selection = useSelectionStore();
  const groups = useProjectStore((state) => state.groups);
  const activeGroupId = useEditorStore((state) => state.activeGroupId);
  const group = groups.find((entry) => entry.id === (selection.groupId ?? activeGroupId));

  const natural = selection.kind === 'text' ? 'text' : group ? 'photo' : 'sheet';
  const autoTab = allowed.includes(natural) ? natural : allowed[0];
  const tab = pinned && allowed.includes(pinned) ? pinned : autoTab;

  return (
    <aside className="flex w-[17rem] shrink-0 flex-col border-l border-line bg-surface">
      <div className="border-b border-line p-2">
        <Tabs value={tab} options={options} onChange={setPinned} />
        {pinned ? (
          <button type="button" onClick={() => setPinned(null)} className="mt-1 text-2xs text-ink-faint hover:text-accent">
            following selection again
          </button>
        ) : null}
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
        {tab === 'sheet' ? <PaperPanel layout={layout} /> : null}
        {tab === 'group' ? <GroupPanel group={group} layout={layout} /> : null}
        {tab === 'photo' ? <PhotoPanel group={group} selection={selection} layout={layout} onOpenCrop={onOpenCrop} /> : null}
        {tab === 'text' ? <TextPanel group={group} selection={selection} layout={layout} /> : null}
      </div>
    </aside>
  );
}
