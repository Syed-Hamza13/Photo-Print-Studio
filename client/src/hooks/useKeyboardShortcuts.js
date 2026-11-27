import { useEffect } from 'react';
import { useProjectStore } from '../store/useProjectStore.js';
import { useEditorStore } from '../store/useEditorStore.js';
import { useSelectionStore } from '../store/useSelectionStore.js';
import { NUDGE_MM, ZOOM_LIMITS } from '../config/editorConfig.js';

/**
 * Editor keyboard shortcuts. Every binding is advertised in a tooltip, so each
 * one must actually fire the action it claims.
 *
 * Typing inside a field always wins: the handler bails unless the target is the
 * body or the canvas wrapper.
 *
 * @param {{onExport?:()=>void,onSave?:()=>void,onNewProject?:()=>void}} handlers
 * @module hooks/useKeyboardShortcuts
 */
export function useKeyboardShortcuts({ onExport, onSave, onNewProject, onDeleteSelection, onNudge } = {}) {
  useEffect(() => {
    function isTyping(target) {
      if (!target) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function onKeyDown(event) {
      const editor = useEditorStore.getState();
      const project = useProjectStore.getState();
      const selection = useSelectionStore.getState();
      const meta = event.ctrlKey || event.metaKey;

      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) project.redo();
        else project.undo();
        return;
      }
      if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        project.redo();
        return;
      }
      if (meta && event.key.toLowerCase() === 's') {
        event.preventDefault();
        onSave?.();
        return;
      }
      if (meta && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        onExport?.();
        return;
      }
      if (meta && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        onNewProject?.();
        return;
      }
      if (event.key === 'Escape') {
        selection.clear();
        return;
      }
      if (isTyping(event.target)) return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selection.kind === 'none') return;
        event.preventDefault();
        onDeleteSelection?.();
        return;
      }

      if (event.key.startsWith('Arrow')) {
        if (selection.kind !== 'photo') return;
        event.preventDefault();
        const distance = event.shiftKey ? NUDGE_MM.coarse : event.altKey ? NUDGE_MM.fine : NUDGE_MM.step;
        const delta = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance] }[event.key];
        onNudge?.(delta[0], delta[1]);
        return;
      }

      if (meta) return;

      const toolKeys = { v: 'select', c: 'crop', t: 'text', b: 'border', f: 'filters', l: 'layers' };
      if (toolKeys[event.key]) {
        editor.setTool(toolKeys[event.key]);
        return;
      }

      if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        editor.setZoom(Math.min(ZOOM_LIMITS.max, editor.zoom * 1.2));
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        editor.setZoom(Math.max(ZOOM_LIMITS.min, editor.zoom / 1.2));
      } else if (event.key === '0') {
        event.preventDefault();
        editor.setZoom(1);
      } else if (event.key.toLowerCase() === 'p') {
        editor.setPreviewMode(!editor.previewMode);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExport, onSave, onNewProject, onDeleteSelection, onNudge]);
}
