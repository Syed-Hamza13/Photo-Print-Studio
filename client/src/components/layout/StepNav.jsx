import { ArrowLeft, ArrowRight, Download } from 'lucide-react';
import { WORKFLOW_STEPS } from '../../store/useEditorStore.js';
import { Button } from '../ui/index.js';
import { cn } from '../../utils/cn.js';

const LABELS = Object.freeze({
  upload: 'Upload photos',
  edit: 'Edit photos',
  grid: 'Grid & export',
});

const HINTS = Object.freeze({
  upload: 'Choose the photographs. Nothing leaves this browser.',
  edit: 'Crop, brightness, size and units for each photo.',
  grid: 'Sheet, margins, gaps, copies and the PDF.',
});

/**
 * The three screens, in order, with the way forward and back.
 *
 * Steps are navigation only. Every control inside a step writes to the same
 * project store, so moving between them cannot change a measurement, and undo
 * keeps working across all three.
 *
 * @module components/layout/StepNav
 */
export function StepNav({ step, onStep, canEdit, canGrid, onFinish, canFinish }) {
  const index = WORKFLOW_STEPS.indexOf(step);
  const reachable = { upload: true, edit: canEdit, grid: canGrid };
  const previous = WORKFLOW_STEPS[index - 1] ?? null;
  const next = WORKFLOW_STEPS[index + 1] ?? null;

  return (
    <nav
      aria-label="Workflow step"
      className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-muted px-3 py-1.5"
    >
      <ol className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {WORKFLOW_STEPS.map((entry, position) => {
          const isCurrent = entry === step;
          return (
            <li key={entry}>
              <button
                type="button"
                disabled={!reachable[entry] || isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onStep(entry)}
                title={HINTS[entry]}
                aria-label={`${position + 1}. ${LABELS[entry]}`}
                className={cn(
                  'flex items-center gap-1.5 rounded-control border px-2 py-1 text-2xs whitespace-nowrap',
                  isCurrent
                    ? 'border-accent bg-accent-soft font-medium text-accent'
                    : reachable[entry]
                      ? 'border-line bg-surface text-ink-muted hover:border-accent hover:text-accent'
                      : 'border-line bg-surface text-ink-faint',
                )}
              >
                <span
                  className={cn(
                    'flex size-4 items-center justify-center rounded-full text-[10px]',
                    isCurrent ? 'bg-accent text-surface' : 'bg-surface-sunken text-ink-muted',
                  )}
                >
                  {position + 1}
                </span>
                {LABELS[entry]}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          size="small"
          icon={ArrowLeft}
          disabled={!previous}
          onClick={() => onStep(previous)}
          aria-label="Back"
        >
          Back
        </Button>
        {next ? (
          <Button
            size="small"
            variant="primary"
            icon={ArrowRight}
            iconSide="right"
            aria-label={`Continue to ${LABELS[next]}`}
            disabled={!reachable[next]}
            onClick={() => onStep(next)}
          >
            {LABELS[next]}
          </Button>
        ) : (
          <Button size="small" variant="primary" icon={Download} disabled={!canFinish} onClick={onFinish}>
            Export PDF
          </Button>
        )}
      </div>
    </nav>
  );
}
