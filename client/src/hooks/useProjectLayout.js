import { useMemo } from 'react';
import { useProjectStore } from '../store/useProjectStore.js';
import { computeProjectLayout, describeLayout } from '../features/auto-layout/services/layoutService.js';

/**
 * Memoised layout for the current document.
 *
 * Layout is pure arithmetic on millimetres, so it is recomputed on every paper,
 * group or arrangement change rather than cached in the store — a derived value
 * stored in state would be a second source of truth.
 *
 * @module hooks/useProjectLayout
 */
export function useProjectLayout() {
  const paper = useProjectStore((state) => state.paper);
  const groups = useProjectStore((state) => state.groups);
  const edits = useProjectStore((state) => state.edits);
  const assets = useProjectStore((state) => state.assets);
  const arrangementMode = useProjectStore((state) => state.arrangementMode);
  const dpi = useProjectStore((state) => state.dpi);

  return useMemo(() => {
    const project = { paper, groups, edits, assets, arrangementMode, dpi };
    const layout = computeProjectLayout(project);
    return { layout, summary: describeLayout(layout), project };
  }, [paper, groups, edits, assets, arrangementMode, dpi]);
}

/** The same layout for code that needs it outside render (export, autosave). */
export function currentLayout() {
  const state = useProjectStore.getState();
  return computeProjectLayout(state);
}
