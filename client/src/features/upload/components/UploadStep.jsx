import { useState } from 'react';
import { FolderOpen, Images, PencilLine, Plus, Trash2, Upload } from 'lucide-react';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSettingsStore } from '../../../store/useSettingsStore.js';
import { getAssetUrl } from '../../../engines/image/assetRegistry.js';
import { assessResolution, formatLength } from '../../../engines/measurement/index.js';
import { Button, Divider } from '../../../components/ui/index.js';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { cn } from '../../../utils/cn.js';

const QUALITY_TEXT = Object.freeze({
  ok: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
});

/**
 * Step 1 of the wizard: get the photographs in, then look at them.
 *
 * One card per source file, with the print size, copy count and delivered DPI of
 * the group that owns it — so a photo too small to print is obvious before the
 * user reaches the sheet. Everything here only calls the same store actions the
 * editor uses; the cards are a different view of the same document.
 *
 * @module features/upload/components/UploadStep
 */
export function UploadStep({ onPickFiles, onFiles, onOpenProjects, onAddGroup, onEdit, onRemove, onContinue }) {
  const groups = useProjectStore((state) => state.groups);
  const assets = useProjectStore((state) => state.assets);
  const dpi = useProjectStore((state) => state.dpi);
  const unit = useSettingsStore((state) => state.unit);
  const [isOver, setIsOver] = useState(false);

  const cards = Object.values(assets).map((asset) => ({
    asset,
    group: groups.find((entry) => entry.assetIds.includes(asset.id)) ?? null,
  }));

  return (
    <section
      className="scrollbar-thin relative flex-1 overflow-y-auto bg-canvas"
      onDragOver={(event) => {
        if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setIsOver(false);
      }}
      onDrop={(event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return;
        event.preventDefault();
        setIsOver(false);
        onFiles?.(files);
      }}
    >
      <div className={cn('mx-auto flex w-full max-w-4xl flex-col gap-4 p-5', isOver && 'ring-2 ring-inset ring-accent')}>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-ink">Upload the photographs</h1>
            <p className="mt-0.5 max-w-[38rem] text-2xs leading-4 text-ink-muted">
              JPG, PNG or WEBP — several at a time. Files are read in this browser and are never uploaded for storage. Each
              person becomes a photo group with its own print size and number of copies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="primary" size="small" icon={Upload} onClick={onPickFiles}>
              Choose files
            </Button>
            <Button size="small" icon={FolderOpen} onClick={onOpenProjects}>
              Open a saved project
            </Button>
            <Button size="small" icon={Plus} onClick={onAddGroup}>
              Empty group
            </Button>
          </div>
        </header>

        {!cards.length ? (
          <EmptyState
            icon={Images}
            title="No photographs yet"
            description="Drop them anywhere on this page, or press Choose files. When they arrive you will see one card per photo with its size, copies and print quality."
          />
        ) : null}

        {cards.length ? (
          <>
            <Divider label={`Photos · ${cards.length}`} />
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {cards.map(({ asset, group }) => (
                <li
                  key={asset.id}
                  className="flex gap-2 rounded-panel border border-line bg-surface-muted p-2"
                >
                  <PhotoThumb asset={asset} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate text-2xs font-medium text-ink" title={asset.name}>
                      {asset.name}
                    </p>
                    <p className="tabular mt-0.5 text-2xs text-ink-faint">{`${asset.widthPx} x ${asset.heightPx} px`}</p>
                    {group ? (
                      <>
                        <p className="tabular mt-1 text-2xs text-ink-muted">
                          {`${formatLength(group.widthMm, unit, { decimals: 1 })} x ${formatLength(group.heightMm, unit, { decimals: 1 })} · ${group.quantity} copies`}
                        </p>
                        <QualityLine asset={asset} group={group} dpi={dpi} />
                      </>
                    ) : (
                      <p className="mt-1 text-2xs text-ink-faint">Not on the sheet</p>
                    )}
                    <div className="mt-auto flex items-center gap-1 pt-1.5">
                      <Button
                        size="xsmall"
                        icon={PencilLine}
                        disabled={!group}
                        onClick={() => onEdit?.(group?.id, asset.id)}
                      >
                        Edit
                      </Button>
                      <Button size="xsmall" variant="danger" icon={Trash2} onClick={() => onRemove?.(asset.id)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <p className="text-2xs leading-4 text-ink-faint">
              Removing a photo takes every copy of it off the sheet. Ctrl+Z brings it back.
            </p>
          </>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
          <span className="text-2xs text-ink-faint">
            {groups.length} group{groups.length === 1 ? '' : 's'} · {cards.length} photo{cards.length === 1 ? '' : 's'}
          </span>
          <Button variant="primary" size="small" disabled={!groups.length} onClick={onContinue}>
            Continue to editing
          </Button>
        </div>
      </div>
    </section>
  );
}

function PhotoThumb({ asset }) {
  const url = safeAssetUrl(asset.id);

  return (
    <div className="size-20 shrink-0 overflow-hidden rounded-[6px] border border-line bg-surface">
      {url ? (
        <img src={url} alt={asset.name} className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-[9px] text-ink-faint">gone</span>
      )}
    </div>
  );
}

/** The same verdict the export dialog uses, so step 1 and step 3 never disagree. */
function QualityLine({ asset, group, dpi }) {
  const verdict = assessResolution(asset.widthPx, group.widthMm, dpi);

  return (
    <p className={cn('tabular text-2xs', QUALITY_TEXT[verdict.level])} title={verdict.message}>
      {`~${Math.round(verdict.dpi)} DPI at this size`}
    </p>
  );
}

/** `getAssetUrl` throws for an id the registry never saw; a card must not crash the page. */
function safeAssetUrl(assetId) {
  try {
    return getAssetUrl(assetId);
  } catch {
    return null;
  }
}
