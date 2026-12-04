import type { DomainEvent } from '@entropy/contracts';
import { ghostDiff, type GhostChange } from '@entropy/core';
import { useMemo, useState } from 'react';
import './enhancements.css';
import './decay.css';

interface GhostPanelProps {
  readonly events: readonly DomainEvent[];
  readonly now: number;
  /** The Observatory's viewed time. */
  readonly viewAt: number;
  readonly formatTime: (ms: number) => string;
  readonly formatCents: (cents: number) => string;
  /** Which changes this realm shows. */
  readonly realm: 'clockspire' | 'gilded-abyss';
}

const TASK_KINDS = new Set<GhostChange['kind']>(['task-created', 'task-closed', 'task-becomes-overdue', 'task-no-longer-overdue', 'late-fee']);

function sentence(change: GhostChange, formatCents: (c: number) => string): string {
  switch (change.kind) {
    case 'task-created': return `"${change.subject}" is created.`;
    case 'task-closed': return `"${change.subject}" is completed or released.`;
    case 'task-becomes-overdue': return `"${change.subject}" becomes overdue.`;
    case 'task-no-longer-overdue': return `"${change.subject}" is no longer overdue.`;
    case 'subscription-added': return `"${change.subject}" is added.`;
    case 'subscription-cancelled': return `"${change.subject}" is cancelled.`;
    case 'subscription-becomes-leak': return `"${change.subject}" becomes a leak.`;
    case 'subscription-no-longer-leak': return `"${change.subject}" is no longer a leak.`;
    case 'late-fee': return `A late fee of ${formatCents(change.cents ?? 0)} on "${change.subject}".`;
    case 'charges': return `${change.count} charge${change.count === 1 ? '' : 's'} of "${change.subject}", ${formatCents(change.cents ?? 0)} in total.`;
  }
}

/** The ghost: what differs between now and the viewed time, never shown as recorded fact. Off by default. */
export function GhostPanel({ events, now, viewAt, formatTime, formatCents, realm }: GhostPanelProps) {
  const [open, setOpen] = useState(false);
  const diff = useMemo(() => (open ? ghostDiff(events, now, viewAt) : undefined), [open, events, now, viewAt]);
  const changes = (diff?.changes ?? []).filter((c) => (realm === 'clockspire' ? TASK_KINDS.has(c.kind) : !TASK_KINDS.has(c.kind) || c.kind === 'late-fee'));
  return (
    <section className="panel ghost-panel" aria-labelledby="ghost-heading" data-testid="ghost-panel">
      <div className="row ghost-head">
        <h2 id="ghost-heading">The ghost</h2>
        <button type="button" aria-pressed={open} onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide what is not recorded' : 'Show what is not recorded'}
        </button>
      </div>
      {diff && (
        <div className="ghost-body" aria-live="polite">
          {diff.direction === 'none' ? (
            <p className="note">Move the Observatory away from now to see what is not recorded at that moment.</p>
          ) : (
            <>
              {/* Owner 2026-12-04: in the past view the badge reads "not happened at the viewed time". */}
              <p className="ghost-intro">
                <span className="badge hypothetical">{diff.direction === 'projected' ? 'projected, not recorded' : 'not happened at the viewed time'}</span>{' '}
                {diff.direction === 'projected'
                  ? `Between now and ${formatTime(viewAt)}, if nothing changes:`
                  : `At ${formatTime(viewAt)}, these had not happened yet. They were recorded later:`}
              </p>
              {changes.length === 0 ? (
                <p className="note">Nothing changes in this realm.</p>
              ) : (
                <ul className="ghost-list" data-testid="ghost-changes">
                  {changes.map((c, i) => (
                    <li key={`${c.kind}-${c.subject}-${i}`}>{sentence(c, formatCents)}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
