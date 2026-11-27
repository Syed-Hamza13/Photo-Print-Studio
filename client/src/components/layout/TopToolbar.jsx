import { useRef } from 'react';
import {
  Eye,
  FileDown,
  FilePlus2,
  FolderOpen,
  ImageDown,
  Redo2,
  Save,
  Scan,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { UNIT_OPTIONS } from '@photoprint/shared';
import { useEditorStore, BASE_PIXELS_PER_MM } from '../../store/useEditorStore.js';
import { useProjectStore } from '../../store/useProjectStore.js';
import { useSettingsStore } from '../../store/useSettingsStore.js';
import { Button, Divider, Dropdown, IconButton, Input, Select, Tooltip } from '../ui/index.js';
import { APP_INFO } from '../../config/appConfig.js';
import { EXPORT_TARGETS } from '../../config/exportConfig.js';
import { ZOOM_LIMITS } from '../../config/editorConfig.js';
import { cn } from '../../utils/cn.js';

/**
 * Top toolbar — the single place a user starts any action. Every button here
 * performs exactly what its tooltip claims.
 *
 * @module components/layout/TopToolbar
 */
export function TopToolbar({ onUpload, onNewProject, onExport, onOpenProjects, onSaveNow, canExport, savedLabel }) {
  const fileInput = useRef(null);
  const projectName = useProjectStore((state) => state.name);
  const rename = useProjectStore((state) => state.rename);
  const canUndo = useProjectStore((state) => state.past.length > 0);
  const canRedo = useProjectStore((state) => state.future.length > 0);
  const undo = useProjectStore((state) => state.undo);
  const redo = useProjectStore((state) => state.redo);

  const zoom = useEditorStore((state) => state.zoom);
  const setZoom = useEditorStore((state) => state.setZoom);
  const previewMode = useEditorStore((state) => state.previewMode);
  const setPreviewMode = useEditorStore((state) => state.setPreviewMode);
  const busy = useEditorStore((state) => state.busy);

  const unit = useSettingsStore((state) => state.unit);
  const setUnit = useSettingsStore((state) => state.setUnit);

  function pickFiles() {
    fileInput.current?.click();
  }

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onUpload?.(files);
          event.target.value = '';
        }}
      />

      <span className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-control bg-accent text-white">
          <Scan size={15} />
        </span>
        <span className="flex flex-col leading-none">
          <span className="text-xs font-semibold tracking-tight text-ink">{APP_INFO.name}</span>
          <span className="text-[10px] text-ink-faint">print-exact photo sheets</span>
        </span>
      </span>

      <Divider vertical />

      <Input
        value={projectName}
        onChange={(event) => rename(event.target.value)}
        aria-label="Project name"
        className="w-44"
        size="small"
      />

      <div className="ml-1 flex items-center gap-0.5">
        <IconButton icon={FilePlus2} label="New project" shortcut="Ctrl+N" onClick={onNewProject} />
        <IconButton icon={Upload} label="Upload photos" onClick={pickFiles} />
        <IconButton icon={FolderOpen} label="Open a saved project" onClick={onOpenProjects} />
        <IconButton icon={Save} label={savedLabel ?? 'Save project now'} shortcut="Ctrl+S" onClick={onSaveNow} />
      </div>

      <Divider vertical />

      <div className="flex items-center gap-0.5">
        <Tooltip label="Undo" shortcut="Ctrl+Z">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            className={cn(
              'flex size-7 items-center justify-center rounded-control text-ink-muted hover:bg-surface-sunken hover:text-ink',
              'disabled:pointer-events-none disabled:opacity-35',
            )}
          >
            <Undo2 size={15} />
          </button>
        </Tooltip>
        <Tooltip label="Redo" shortcut="Ctrl+Shift+Z">
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            className={cn(
              'flex size-7 items-center justify-center rounded-control text-ink-muted hover:bg-surface-sunken hover:text-ink',
              'disabled:pointer-events-none disabled:opacity-35',
            )}
          >
            <Redo2 size={15} />
          </button>
        </Tooltip>
      </div>

      <Divider vertical />

      <div className="flex items-center gap-0.5">
        <IconButton icon={ZoomOut} label="Zoom out" shortcut="-" onClick={() => setZoom(clamp(zoom / 1.2))} />
        <span className="tabular w-12 text-center text-2xs text-ink-muted">{Math.round(zoom * 100)}%</span>
        <IconButton icon={ZoomIn} label="Zoom in" shortcut="+" onClick={() => setZoom(clamp(zoom * 1.2))} />
        <Tooltip label="Screen scale only — print size never changes">
          <span className="tabular text-2xs text-ink-faint">
            {Math.round(zoom * BASE_PIXELS_PER_MM * 25.4)} dpi on screen
          </span>
        </Tooltip>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Tooltip label="Preview mode hides guides and selection">
          <Button
            variant={previewMode ? 'primary' : 'secondary'}
            size="small"
            icon={Eye}
            active={previewMode}
            onClick={() => setPreviewMode(!previewMode)}
          >
            Preview
          </Button>
        </Tooltip>

        <Select
          size="small"
          value={unit}
          options={UNIT_OPTIONS.map((option) => ({ value: option.value, label: option.value }))}
          onChange={setUnit}
          className="w-[5.5rem]"
          aria-label="Display unit"
        />

        <Button size="small" icon={ImageDown} onClick={() => onExport?.({ target: EXPORT_TARGETS.png })} disabled={!canExport || Boolean(busy)}>
          Image
        </Button>

        <Dropdown
          label="Export options"
          trigger={<FileDown size={14} />}
          items={[
            { icon: FileDown, label: 'Export PDF (current settings)', onSelect: () => onExport?.({ target: EXPORT_TARGETS.pdf }) },
            { icon: ImageDown, label: 'Export page 1 as PNG', onSelect: () => onExport?.({ target: EXPORT_TARGETS.png }) },
            { separator: true },
            { icon: Scan, label: 'Preview with guides off', onSelect: () => setPreviewMode(true) },
          ]}
        />

        <Button variant="primary" size="small" icon={FileDown} loading={Boolean(busy)} disabled={!canExport} onClick={() => onExport?.({ target: EXPORT_TARGETS.pdf, openDialog: true })}>
          Export PDF
        </Button>
      </div>
    </header>
  );
}

function clamp(value) {
  return Math.max(ZOOM_LIMITS.min, Math.min(ZOOM_LIMITS.max, value));
}
