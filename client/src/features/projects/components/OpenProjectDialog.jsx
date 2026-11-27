import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../../components/ui/index.js';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { deleteProject, listProjects, persistenceNotice } from '../../../services/persistence.js';
import { clearRasterCache } from '../../../engines/image/rasterService.js';
import { openProject } from '../services/projectService.js';
import { useToastStore } from '../../../store/useToastStore.js';

/**
 * Saved-project picker. Lists what this browser holds, loads a document and puts
 * its photo bytes back into the asset registry so the sheet rebuilds exactly.
 *
 * @module features/projects/components/OpenProjectDialog
 */
export function OpenProjectDialog({ open, onClose, onLoaded }) {
  const [projects, setProjects] = useState([]);
  const [loadingId, setLoadingId] = useState(null);
  const push = useToastStore((state) => state.push);

  const refresh = useCallback(async () => {
    setProjects(await listProjects());
  }, []);

  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  async function handleOpen(projectId) {
    setLoadingId(projectId);
    const result = await openProject(projectId);
    setLoadingId(null);

    if (!result.ok) {
      push({ kind: 'error', message: 'Could not open that project', detail: result.message });
      return;
    }

    if (result.missing > 0) {
      push({
        kind: 'warning',
        message: `${result.missing} photo(s) could not be restored`,
        detail: 'Their sizes, crops and text are back; re-upload the images to print them again.',
      });
    } else {
      push({ kind: 'success', message: `Opened ${result.name}` });
    }

    clearRasterCache();
    onLoaded?.();
    onClose?.();
  }

  async function handleDelete(projectId) {
    await deleteProject(projectId);
    refresh();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Saved projects"
      description={persistenceNotice()}
      size="medium"
      footer={<Button size="small" onClick={onClose}>Close</Button>}
    >
      {!projects.length ? (
        <EmptyState
          icon={FolderOpen}
          title="Nothing saved in this browser yet"
          description="Saving stores the sheet and its photos locally. Nothing is uploaded, and clearing browser data removes these projects."
        />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex items-center gap-2 rounded-control border border-line bg-surface-muted px-2.5 py-2"
            >
              <button type="button" onClick={() => handleOpen(project.id)} className="flex min-w-0 flex-1 flex-col items-start text-left">
                <span className="truncate text-xs font-medium text-ink">{project.name}</span>
                <span className="tabular text-2xs text-ink-faint">
                  {new Date(project.updatedAt).toLocaleString()} · {project.photoCount} photo{project.photoCount === 1 ? '' : 's'}
                </span>
              </button>
              <Button size="xsmall" variant="primary" loading={loadingId === project.id} onClick={() => handleOpen(project.id)}>
                Open
              </Button>
              <Button size="xsmall" variant="ghost" icon={Trash2} tooltip="Delete this project" aria-label={`Delete ${project.name}`} onClick={() => handleDelete(project.id)} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
