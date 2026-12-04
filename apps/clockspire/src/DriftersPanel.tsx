import type { Command } from '@entropy/contracts';
import { storyState } from '@entropy/ui';
import { drifterActionCommand, type DrifterAction, type DrifterCue } from '@entropy/world';
import { useEffect, useState } from 'react';
import { DrifterRoamers, ROAMING_CAP } from './DrifterRoamers';
import { HandHint } from './HandHint';
import { HandPointer } from './HandPointer';
import drifterArt from './assets/characters/cutouts/drifter.webp';
import { dueAtFromDateInput, formatDate } from './format';

interface DriftersPanelProps {
  readonly drifters: readonly DrifterCue[];
  readonly live: boolean;
  /** Task ID caught by another input (for example the Hand of Time), or undefined. */
  readonly caughtByGesture?: string | undefined;
  /** Changes on every gesture catch, so catching the same Drifter again reopens the panel. */
  readonly gestureCatchKey?: number | undefined;
  readonly newId: () => string;
  readonly clock: () => number;
  /** Submits a built command; `onAccepted` runs only for a new accepted event. */
  readonly submit: (command: Command, success: string, onAccepted?: () => void) => void;
}

const ACTION_LABEL: Record<DrifterAction, string> = {
  restore: 'Restore',
  reschedule: 'Reschedule',
  release: 'Release',
};

const ACTION_HELP: Record<DrifterAction, string> = {
  restore: 'Undo the latest postponement: the task returns to its previous due date.',
  reschedule: 'Choose a new due date.',
  release: 'Let the task go. It will no longer be active.',
};

/**
 * Drifters are postponed tasks, bound by task ID. Catching one only opens the choice panel;
 * nothing changes until a choice is confirmed and the engine accepts the command.
 */
export function DriftersPanel({ drifters, live, caughtByGesture, gestureCatchKey, newId, clock, submit }: DriftersPanelProps) {
  const [caughtId, setCaughtId] = useState<string>();
  const [action, setAction] = useState<DrifterAction>();
  const [date, setDate] = useState('');
  const [problem, setProblem] = useState<string>();
  const [choicePanel, setChoicePanel] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (caughtByGesture !== undefined) catchDrifter(caughtByGesture);
  }, [caughtByGesture, gestureCatchKey]);

  const caught = drifters.find((d) => d.taskId === caughtId);

  function catchDrifter(taskId: string) {
    storyState('drifter-caught'); // the story reacts to the catch; the catch itself changes nothing
    setCaughtId(taskId);
    setAction(undefined);
    setDate('');
    setProblem(undefined);
  }

  function release() {
    setCaughtId(undefined);
    setAction(undefined);
    setProblem(undefined);
  }

  function confirm() {
    if (!caught || !action) return;
    const dueAt = dueAtFromDateInput(date);
    const built = drifterActionCommand(caught, action, {
      commandId: newId(),
      issuedAt: clock(),
      ...(dueAt === undefined ? {} : { dueAt }),
    });
    if (!built.ok) {
      setProblem(built.reason);
      return;
    }
    submit(built.command, `${ACTION_LABEL[action]}: "${caught.title}".`, release);
  }

  return (
    <section className="panel drifters" aria-labelledby="drifters-heading">
      <h2 id="drifters-heading">Drifters ({drifters.length})</h2>
      {drifters.length > 0 && (
        <p className="drifter-explain">
          Each Drifter is a postponed task. It is still in your ledger with its new date. Catch one to decide:{' '}
          <b>Restore</b> it to its previous date, <b>Reschedule</b> it, or <b>Release</b> it.
        </p>
      )}
      {/* The Drifters roam the whole screen as creatures; these cards stay the full list. */}
      {drifters.length > ROAMING_CAP && (
        <p className="drifter-archive-note">
          {drifters.length - ROAMING_CAP} more {drifters.length - ROAMING_CAP === 1 ? 'Drifter waits' : 'Drifters wait'} in the Archive below, not roaming.
        </p>
      )}
      <DrifterRoamers drifters={drifters} caughtId={caught?.taskId} onCatch={catchDrifter} />
      {drifters.length > 0 && <HandHint panelOpen={Boolean(caught)} />}
      {drifters.length === 0 ? (
        <p className="empty">No Drifters. A task becomes a Drifter when it is postponed.</p>
      ) : (
        <ul className="drifter-list">
          {drifters.map((drifter) => (
            <li key={drifter.taskId}>
              <button
                type="button"
                className={`drifter${drifter.overdue ? ' drifter-overdue' : ''}${drifter.taskId === caughtId ? ' drifter-caught' : ''}`}
                data-task-id={drifter.taskId}
                aria-pressed={drifter.taskId === caughtId}
                aria-label={`Catch the Drifter of ${drifter.title}`}
                onClick={() => (drifter.taskId === caughtId ? release() : catchDrifter(drifter.taskId))}
              >
                <img className="drifter-wisp" src={drifterArt} width={256} height={242} alt="" aria-hidden="true" draggable={false} />
                <span className="drifter-title">{drifter.title}</span>
                <span className="meta">
                  {drifter.dueAt === undefined ? 'no due date' : `due ${formatDate(drifter.dueAt)}`} · postponed{' '}
                  {drifter.postponementCount} {drifter.postponementCount === 1 ? 'time' : 'times'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {caught && (
        <div ref={setChoicePanel} className="drifter-panel" role="group" aria-labelledby="drifter-panel-heading">
          {/* With the camera on, the finger works as a pointer here: pinch to press. */}
          <HandPointer scope={choicePanel} />
          <h3 id="drifter-panel-heading">Caught: {caught.title}</h3>
          <p className="note">Catching changes nothing. Choose what happens, then confirm.</p>
          <fieldset disabled={!live}>
            <legend className="visually-hidden">Choose an action</legend>
            {(['restore', 'reschedule', 'release'] as const).map((choice) => {
              const available = caught.actions.includes(choice);
              return (
                <label key={choice} className={`drifter-choice${available ? '' : ' unavailable'}`}>
                  <input
                    type="radio"
                    name="drifter-action"
                    value={choice}
                    disabled={!available}
                    checked={action === choice}
                    onChange={() => setAction(choice)}
                  />
                  <span>
                    <strong>{ACTION_LABEL[choice]}</strong>{' '}
                    {available ? ACTION_HELP[choice] : 'Not available: a later scheduling change superseded the postponement.'}
                  </span>
                </label>
              );
            })}
            {action === 'reschedule' && (
              <label className="drifter-date">
                New due date
                <input id="drifter-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            )}
            {problem && (
              <p className="message error" role="alert">
                {problem}
              </p>
            )}
            <div className="drifter-actions">
              <button type="button" disabled={!action} onClick={confirm}>
                Confirm {action ? ACTION_LABEL[action].toLowerCase() : ''}
              </button>
              <button type="button" onClick={release}>
                Let go without changing anything
              </button>
            </div>
          </fieldset>
        </div>
      )}
    </section>
  );
}
