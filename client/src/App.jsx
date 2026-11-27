import { useCallback, useEffect, useRef, useState } from 'react';
import { TopToolbar } from './components/layout/TopToolbar.jsx';
import { LeftSidebar } from './components/layout/LeftSidebar.jsx';
import { RightSidebar } from './components/layout/RightSidebar.jsx';
import { StepNav } from './components/layout/StepNav.jsx';
import { Workspace } from './components/layout/Workspace.jsx';
import { StatusBar } from './components/layout/StatusBar.jsx';
import { ToastStack } from './components/feedback/ToastStack.jsx';
import { CropModal } from './features/image-editing/components/CropModal.jsx';
import { ExportDialog } from './features/pdf-export/components/ExportDialog.jsx';
import { OpenProjectDialog } from './features/projects/components/OpenProjectDialog.jsx';
import { UploadStep } from './features/upload/components/UploadStep.jsx';
import { addTextToGroup } from './features/text-editor/services/textService.js';
import { saveNow } from './features/projects/services/projectService.js';
import { useProjectLayout } from './hooks/useProjectLayout.js';
import { useFileUpload } from './hooks/useFileUpload.js';
import { usePdfExport } from './hooks/usePdfExport.js';
import { useAutosave } from './hooks/useAutosave.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { useEditorStore, WORKFLOW_STEPS } from './store/useEditorStore.js';
import { useProjectStore } from './store/useProjectStore.js';
import { useSelectionStore } from './store/useSelectionStore.js';
import { useToastStore } from './store/useToastStore.js';
import { EXPORT_TARGETS } from './config/exportConfig.js';
import { isPersistenceAvailable } from './services/persistence.js';
import { clearRasterCache } from './engines/image/rasterService.js';
import { round } from './engines/measurement/index.js';

/**
 * Application shell: a three-step wizard over the editor — upload, edit, grid.
 *
 * The component owns no measurement logic. It resolves the layout once, hands the
 * same layout object to the preview and to every panel, and routes user intents to
 * the store that owns them — which is what keeps preview, panels and export in
 * agreement about how big everything is.
 *
 * Steps only change which panels are on screen. Every panel writes to the same
 * project store, so stepping back and forth is not an edit and undo keeps working
 * across all three screens.
 *
 * @module App
 */
export default function App() {
  const { layout, summary } = useProjectLayout();
  const { ingest } = useFileUpload();
  const exporter = usePdfExport();

  const groups = useProjectStore((state) => state.groups);
  const assets = useProjectStore((state) => state.assets);
  const activeGroupId = useEditorStore((state) => state.activeGroupId);
  const setTool = useEditorStore((state) => state.setTool);
  const setActiveGroup = useEditorStore((state) => state.setActiveGroup);
  const step = useEditorStore((state) => state.step);
  const setStep = useEditorStore((state) => state.setStep);
  const selection = useSelectionStore();
  const push = useToastStore((state) => state.push);

  const [crop, setCrop] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const warnedStorage = useRef(false);
  const fileInput = useRef(null);

  const busy = useEditorStore((state) => state.busy);
  const openFilePicker = useCallback(() => fileInput.current?.click(), []);

  useAutosave({
    onSaved: useCallback((at) => setSavedAt(at), []),
  });

  /** The first group is the working target until the user picks another. */
  useEffect(() => {
    if (!activeGroupId && groups.length) setActiveGroup(groups[0].id);
    if (activeGroupId && !groups.some((group) => group.id === activeGroupId)) {
      setActiveGroup(groups[0]?.id ?? null);
    }
  }, [activeGroupId, groups, setActiveGroup]);

  useEffect(() => {
    if (isPersistenceAvailable() || warnedStorage.current) return;
    warnedStorage.current = true;
    push({
      kind: 'warning',
      message: 'Local storage unavailable',
      detail: 'This browser cannot keep projects after a reload. Export the PDF before closing the tab.',
    });
  }, [push]);

  const activeGroup = groups.find((group) => group.id === (selection.groupId ?? activeGroupId)) ?? groups[0] ?? null;

  const handleFiles = useCallback(
    async (files) => {
      const result = await ingest(files);
      if (!result.groupId) return;
      setActiveGroup(result.groupId);
      // The home screen only exists to get photographs in. Once they are in, show
      // them — but never yank a user who is already working on the sheet.
      if (useEditorStore.getState().step === WORKFLOW_STEPS[0]) setStep(WORKFLOW_STEPS[1]);
    },
    [ingest, setActiveGroup, setStep],
  );

  /** Step 1 card action: the photo and every copy of it leaves the document. */
  const handleRemoveAsset = useCallback(
    (assetId) => {
      const name = useProjectStore.getState().assets[assetId]?.name ?? 'that photo';
      useProjectStore.getState().removeAsset(assetId);

      // With no groups left the editing step has nothing to show, so return to the
      // screen that refills them.
      if (
        useEditorStore.getState().step === WORKFLOW_STEPS[1] &&
        !useProjectStore.getState().groups.length
      ) {
        setStep(WORKFLOW_STEPS[0]);
      }

      push({ kind: 'info', message: `Removed ${name}`, detail: 'Every copy of it is off the sheet. Ctrl+Z brings it back.' });
    },
    [push, setStep],
  );

  const handleNewProject = useCallback(() => {
    useProjectStore.getState().newProject();
    clearRasterCache();
    useSelectionStore.getState().clear();
    setActiveGroup(null);
    setStep(WORKFLOW_STEPS[0]);
    setSavedAt(null);
    push({ kind: 'info', message: 'Started a blank sheet', detail: 'Previous projects stay saved — open them from the toolbar.' });
  }, [push, setActiveGroup, setStep]);

  const handleSave = useCallback(async () => {
    const result = await saveNow();
    if (result.ok) {
      setSavedAt(result.at);
      push({ kind: 'success', message: 'Saved in this browser', detail: 'Photos never leave this device.' });
    } else {
      push({ kind: 'error', message: 'Could not save', detail: result.message });
    }
  }, [push]);

  const handleAddGroup = useCallback(() => {
    const id = useProjectStore.getState().addGroup({ quantity: 8 });
    setActiveGroup(id);
    useSelectionStore.getState().clear();
    push({ kind: 'info', message: 'Empty group added', detail: 'Drop a photo onto it, or press Upload, to give it a source.' });
  }, [push, setActiveGroup]);

  const handleExport = useCallback(
    ({ target = EXPORT_TARGETS.pdf, openDialog = false, pageIndex = 0, options = {} } = {}) => {
      if (openDialog) {
        setExportOpen(true);
        return null;
      }
      return exporter.run({ target, pageIndex, options });
    },
    [exporter],
  );

  const handleSelectPlacement = useCallback(
    (placement) => {
      setActiveGroup(placement.groupId);
      useSelectionStore.getState().selectPhoto(placement.groupId, placement.assetId, placement.slotIndex);
    },
    [setActiveGroup],
  );

  const openCrop = useCallback(
    (groupId, assetId) => {
      const group = groups.find((entry) => entry.id === (groupId ?? activeGroupId)) ?? activeGroup;
      if (!group) {
        push({ kind: 'info', message: 'Add a photo group first', detail: 'Upload a file or press New group.' });
        return;
      }
      const target = assetId ?? (selection.groupId === group.id ? selection.assetId : null) ?? group.assetIds[0];
      if (!target) {
        push({ kind: 'info', message: `${group.name} has no source photo yet`, detail: 'Upload a file, then crop it.' });
        return;
      }
      setTool('crop');
      setCrop({ groupId: group.id, assetId: target });
    },
    [activeGroup, activeGroupId, groups, push, selection.assetId, selection.groupId, setTool],
  );

  const handleAddText = useCallback(() => {
    const group = groups.find((entry) => entry.id === (selection.groupId ?? activeGroupId)) ?? activeGroup;
    const created = addTextToGroup(group);
    if (!created) {
      push({ kind: 'info', message: 'That group has no source photo yet', detail: 'Upload a photo before adding text.' });
      return;
    }
    setTool('text');
  }, [activeGroup, activeGroupId, groups, push, selection.groupId, setTool]);

  /** Arrow keys: the placement moves in millimetres, never in screen pixels. */
  const handleNudge = useCallback(
    (dxMm, dyMm) => {
      const state = useSelectionStore.getState();
      if (state.kind === 'none' || state.slotIndex == null) return;
      const store = useProjectStore.getState();
      const placement = layout.placements.find(
        (entry) => entry.groupId === state.groupId && entry.slotIndex === state.slotIndex,
      );
      if (!placement) return;

      store.setGroupOverride(state.groupId, {
        slotIndex: placement.slotIndex,
        pageIndex: placement.pageIndex,
        xMm: round(placement.xMm + dxMm, 3),
        yMm: round(placement.yMm + dyMm, 3),
        lockedPosition: true,
      });
    },
    [layout.placements],
  );

  const handleDeleteSelection = useCallback(() => {
    const state = useSelectionStore.getState();
    const store = useProjectStore.getState();

    if (state.kind === 'text' && state.textId) {
      store.removeText(state.assetId, state.textId);
      useSelectionStore.getState().selectPhoto(state.groupId, state.assetId, state.slotIndex);
      push({ kind: 'info', message: 'Text box deleted', detail: 'Ctrl+Z brings it back.' });
      return;
    }

    if (state.kind !== 'photo' || !state.assetId) return;
    const group = store.groups.find((entry) => entry.id === state.groupId);
    if (!group) return;

    const remaining = group.assetIds.filter((id) => id !== state.assetId);
    if (remaining.length) {
      store.setGroupAssets(group.id, remaining);
      push({
        kind: 'info',
        message: `Removed ${assets[state.assetId]?.name ?? 'that photo'} from ${group.name}`,
        detail: 'Every copy of that source is gone from the sheet. Ctrl+Z undoes it.',
      });
    } else {
      store.removeGroup(group.id);
      push({ kind: 'info', message: `${group.name} deleted`, detail: 'It had only this one photo. Ctrl+Z undoes it.' });
    }
    useSelectionStore.getState().clear();
  }, [assets, push]);

  useKeyboardShortcuts({
    onExport: () => setExportOpen(true),
    onSave: handleSave,
    onNewProject: handleNewProject,
    onDeleteSelection: handleDeleteSelection,
    onNudge: handleNudge,
  });

  const selectedKey =
    selection.groupId && selection.slotIndex != null ? `${selection.groupId}:${selection.slotIndex}` : null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) handleFiles(files);
          event.target.value = '';
        }}
      />

      <TopToolbar
        onUpload={handleFiles}
        onNewProject={handleNewProject}
        onExport={handleExport}
        onOpenProjects={() => setProjectsOpen(true)}
        onSaveNow={handleSave}
        savedLabel={savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString()}` : undefined}
        canExport={layout.placements.length > 0}
      />

      <StepNav
        step={step}
        onStep={setStep}
        canEdit={groups.length > 0}
        canGrid={groups.length > 0}
        onFinish={() => setExportOpen(true)}
        canFinish={layout.placements.length > 0}
      />

      <div className="flex min-h-0 flex-1">
        {step === WORKFLOW_STEPS[0] ? (
          <UploadStep
            onPickFiles={openFilePicker}
            onFiles={handleFiles}
            onOpenProjects={() => setProjectsOpen(true)}
            onAddGroup={handleAddGroup}
            onEdit={openCrop}
            onRemove={handleRemoveAsset}
            onContinue={() => setStep(WORKFLOW_STEPS[1])}
          />
        ) : (
          <>
            <LeftSidebar
              layout={layout}
              onUpload={openFilePicker}
              onOpenCrop={openCrop}
              onAddText={handleAddText}
              onAddGroup={handleAddGroup}
            />

            <Workspace
              layout={layout}
              selectedKey={selectedKey}
              onSelectPlacement={handleSelectPlacement}
              onFiles={handleFiles}
              onCreateGroup={handleAddGroup}
            />

            <RightSidebar key={step} layout={layout} onOpenCrop={openCrop} step={step} />
          </>
        )}
      </div>

      <StatusBar layout={layout} summary={summary} savedAt={savedAt} />

      <CropModal
        open={Boolean(crop)}
        group={groups.find((group) => group.id === crop?.groupId)}
        assetId={crop?.assetId}
        onClose={() => {
          setCrop(null);
          setTool('select');
        }}
      />

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        layout={layout}
        summary={summary}
        running={exporter.running}
        progress={exporter.result?.progress}
        stage={busy?.stage}
        result={exporter.result}
        error={exporter.error}
        onExport={handleExport}
      />

      <OpenProjectDialog
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        onLoaded={() => {
          setSavedAt(Date.now());
          // A saved project already has its photos, so land on the sheet step.
          setStep(useProjectStore.getState().groups.length ? WORKFLOW_STEPS[2] : WORKFLOW_STEPS[0]);
        }}
      />

      <ToastStack />
    </div>
  );
}
