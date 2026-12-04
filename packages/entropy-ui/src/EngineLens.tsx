import type { DomainEvent } from '@entropy/contracts';
import { explainEvent, sortEvents, type EventExplanation } from '@entropy/core';
import { useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';

/** A projected (not real) effect shown on the ribbon in future mode. Never an event. */
export interface ProjectedMark {
  readonly key: string;
  readonly at: number;
  readonly label: string;
}

interface EngineLensProps {
  /** The full real history. One bead per event, in `(occurredAt, seq)` order. */
  readonly events: readonly DomainEvent[];
  /** Events after this time are shown as not yet happened (past view). */
  readonly asOf: number;
  readonly selectedId: string | undefined;
  readonly onSelect: (event: DomainEvent | undefined) => void;
  /** IDs of events accepted and persisted in this session, which animate once. */
  readonly freshIds: ReadonlySet<string>;
  readonly projected?: readonly ProjectedMark[];
  readonly describe: (event: DomainEvent) => string;
  readonly formatTime: (ms: number) => string;
  readonly formatValue: (field: string, value: unknown) => string;
  /** Extra realm-specific lines for the selected event (for example, a character reaction). */
  readonly renderExtra?: (explanation: EventExplanation) => ReactNode;
}

const DOMAIN: Record<EventExplanation['entityKind'], string> = {
  task: 'Task',
  ledger: 'Ledger',
  subscription: 'Subscription',
  focus: 'Focus',
};

const FIELD_LABEL: Record<string, string> = {
  status: 'Status',
  importance: 'Importance',
  dueAt: 'Due',
  overdue: 'Overdue',
  postponementCount: 'Postponements in effect',
  protected: 'Gold seal',
  amountCents: 'Amount',
  costSignal: 'Cost condition',
  reviewAgeSignal: 'Review-age condition',
  isLeak: 'Leak classification',
  activeMonthlyCents: 'Monthly commitments',
  incomeCents: 'Income recorded',
  expenseCents: 'Expenses recorded',
  recordedBalanceCents: 'Recorded balance',
  focusedMs: 'Focused time',
  title: 'Title',
  monthlyLimitCents: 'Monthly budget limit',
};

const POLICY_LABEL: Record<string, string> = {
  'postpone-default': 'Postponement policy v1: one day later (or one day after now if already due)',
  'subscription-leak': 'Subscription leak policy v1 (D-02): at or below 100,000 cents a month and one calendar month since added',
};

function kindOf(event: DomainEvent): EventExplanation['entityKind'] {
  if (event.type.startsWith('Task')) return 'task';
  if (event.type.startsWith('Subscription')) return 'subscription';
  if (event.type.startsWith('Focus')) return 'focus';
  return 'ledger'; // includes MonthlyBudgetLimitSet and LedgerEntryVoided
}

/** The Engine Lens ribbon: every real event as a bead, and the selected event's cause chain. */
export function EngineLens(props: EngineLensProps) {
  const { events, asOf, selectedId, onSelect, freshIds, projected = [], describe, formatTime, formatValue, renderExtra } = props;
  const ordered = useMemo(() => sortEvents(events), [events]);
  const explanation = useMemo(
    () => (selectedId === undefined ? undefined : explainEvent(events, selectedId)),
    [events, selectedId],
  );
  const beads = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = Math.max(0, ordered.findIndex((e) => e.id === selectedId));

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = ordered.length - 1;
    const next =
      event.key === 'ArrowRight' ? Math.min(last, index + 1)
      : event.key === 'ArrowLeft' ? Math.max(0, index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : undefined;
    if (next === undefined) return;
    event.preventDefault();
    beads.current[next]?.focus();
  }

  return (
    <section className="engine-lens" aria-labelledby="lens-heading">
      <div className="lens-head">
        <h2 id="lens-heading">Engine Lens</h2>
        <p className="lens-hint">
          {ordered.length === 0 ? 'No events yet.' : `${ordered.length} recorded events. Select one to see what it caused.`}
        </p>
      </div>
      <div className="lens-ribbon" role="toolbar" aria-label="Recorded events" aria-orientation="horizontal">
        <span className="lens-thread" aria-hidden="true" />
        {ordered.map((event, index) => {
          const happened = event.occurredAt <= asOf;
          const selected = event.id === selectedId;
          return (
            <button
              key={event.id}
              ref={(element) => {
                beads.current[index] = element;
              }}
              type="button"
              className={[
                'bead',
                `bead-${kindOf(event)}`,
                happened ? '' : 'bead-later',
                selected ? 'bead-selected' : '',
                freshIds.has(event.id) ? 'bead-fresh' : '',
              ].filter(Boolean).join(' ')}
              data-event-id={event.id}
              data-event-seq={event.seq}
              tabIndex={index === focusIndex ? 0 : -1}
              aria-pressed={selected}
              aria-label={`${index + 1}. ${formatTime(event.occurredAt)}: ${describe(event)}${happened ? '' : ' (after the viewed time)'}`}
              onClick={() => onSelect(selected ? undefined : event)}
              onKeyDown={(e) => onKeyDown(e, index)}
            />
          );
        })}
        {projected.map((mark) => (
          <span
            key={mark.key}
            className="bead bead-projected"
            role="img"
            aria-label={`Projected, not real: ${formatTime(mark.at)}: ${mark.label}`}
            title={`Projected: ${mark.label}`}
          />
        ))}
      </div>
      {explanation && (
        <div className="lens-explanation" aria-live="polite" data-testid="lens-explanation">
          <h3>
            {DOMAIN[explanation.entityKind]}: {describe(explanation.event)}
          </h3>
          <dl>
            <dt>When</dt>
            <dd>{formatTime(explanation.event.occurredAt)}</dd>
            <dt>Affected</dt>
            <dd>{explanation.entityName ?? explanation.entityId}</dd>
            <dt>Policy</dt>
            <dd>{explanation.policy ? POLICY_LABEL[explanation.policy.id] ?? explanation.policy.id : 'None: a direct record'}</dd>
            {explanation.event.type === 'LedgerEntryVoided' && (() => {
              const targetId = explanation.event.payload.targetEventId;
              const target = ordered.find((e) => e.id === targetId);
              return (
                <>
                  <dt>Reverses</dt>
                  <dd>
                    {target ? (
                      <button type="button" className="link-button" onClick={() => onSelect(target)}>
                        {describe(target)} ({formatTime(target.occurredAt)})
                      </button>
                    ) : (
                      targetId
                    )}
                  </dd>
                </>
              );
            })()}
          </dl>
          {explanation.changes.length === 0 ? (
            <p>No derived value changed at that moment.</p>
          ) : (
            <table className="lens-changes">
              <caption className="visually-hidden">Derived values before and after this event</caption>
              <thead>
                <tr>
                  <th scope="col">Value</th>
                  <th scope="col">Before</th>
                  <th scope="col">After</th>
                </tr>
              </thead>
              <tbody>
                {explanation.changes.map((change) => (
                  <tr key={change.field}>
                    <th scope="row">{FIELD_LABEL[change.field] ?? change.field}</th>
                    <td>{formatValue(change.field, change.before)}</td>
                    <td>{formatValue(change.field, change.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {renderExtra?.(explanation)}
        </div>
      )}
    </section>
  );
}
