import { useCallback, useState } from 'react';

/**
 * Drag-and-drop target for photograph files. Returns props to spread on the drop
 * area plus an `isOver` flag for the highlight.
 *
 * @module hooks/useDropZone
 */
export function useDropZone(onFiles, { enabled = true } = {}) {
  const [isOver, setIsOver] = useState(false);

  const hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

  const onDragOver = useCallback(
    (event) => {
      if (!enabled || !hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      setIsOver(true);
    },
    [enabled],
  );

  const onDragLeave = useCallback((event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setIsOver(false);
  }, []);

  const onDrop = useCallback(
    (event) => {
      if (!enabled) return;
      event.preventDefault();
      setIsOver(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length) onFiles?.(files);
    },
    [enabled, onFiles],
  );

  return { isOver, dropProps: { onDragOver, onDragLeave, onDrop } };
}
