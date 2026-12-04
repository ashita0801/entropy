import type { Command } from '@entropy/contracts';
import type { WorldState } from '@entropy/core';
import { useState } from 'react';
import { formatDate } from './format';

export const CLOSING_LINE = 'One engine. Two worlds. One timeline. Every choice has a consequence.';

interface ConsciousChoiceProps {
  readonly state: WorldState;
  readonly live: boolean;
  readonly newId: () => string;
  readonly clock: () => number;
  readonly submit: (command: Command, success: string, onAccepted?: () => void) => void;
}

/**
 * The Conscious Choice (Tier 4, owner-approved 2026-12-02). Optional and resumable. Each act
 * advances only on an accepted command, and the current act is derived from the authoritative
 * state, never from component memory: an open choice resumes at act II, a complete one shows act III.
 */
/** Why the choice exists, in the realm's voice (owner: narrative clarity refinement). */
function ChoiceIntro() {
  return (
    <div className="choice-intro">
      <p>Every task represents a piece of your time. Every commitment asks for a part of your attention.</p>
      <p>But time cannot be given to everything.</p>
      <p>Choose what deserves to remain. Choose what you are ready to release.</p>
      <p>Your choices will become part of the history of this world.</p>
    </div>
  );
}

export function ConsciousChoice({ state, live, newId, clock, submit }: ConsciousChoiceProps) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [confirming, setConfirming] = useState(false);
  const inProgress = state.consciousChoices.find((c) => !c.complete);
  const completed = [...state.consciousChoices].reverse().find((c) => c.complete);
  // 'again': after a finished choice the visitor may begin a new one (the engine allows it once the last is done).
  const [again, setAgain] = useState(false);
  const act: 'I' | 'II' | 'III' = inProgress ? 'II' : completed && !again ? 'III' : 'I';
  const active = state.tasks.filter((t) => t.status === 'active');
  // A new choice needs one task to seal and another to let go.
  const canChooseAgain = active.filter((t) => !t.protected).length >= 2;
  const eligible = act === 'I' ? active.filter((t) => !t.protected) : active.filter((t) => t.id !== inProgress?.protectedTaskId);
  const title = (id: string | undefined) => state.tasks.find((t) => t.id === id)?.title ?? '';

  function reset() {
    setSelected('');
    setConfirming(false);
  }

  function confirm() {
    const task = eligible.find((t) => t.id === selected);
    if (!task) return;
    if (act === 'I') {
      submit(
        { type: 'ProtectTask', commandId: newId(), issuedAt: clock(), taskId: task.id, consciousChoiceId: newId() },
        `"${task.title}" now carries a gold seal.`,
        reset,
      );
    } else if (inProgress) {
      submit(
        { type: 'ReleaseTask', commandId: newId(), issuedAt: clock(), taskId: task.id, consciousChoiceId: inProgress.id },
        `"${task.title}" released.`,
        () => { reset(); setAgain(false); },
      );
    }
  }

  if (act === 'III' && completed) {
    return (
      <section className="panel conscious-choice choice-quiet" aria-labelledby="choice-heading" data-act="III">
        <p className="choice-kicker">The Conscious Choice</p>
        <h2 id="choice-heading">The choice is made</h2>
        <p className="choice-verse">One thing remains. Another is set free.</p>
        <p className="choice-verse-soft">You have chosen what to carry forward and what to leave behind.</p>
        <p>
          You carry <strong>"{title(completed.protectedTaskId)}"</strong> forward under a gold seal, and you let{' '}
          <strong>"{title(completed.releasedTaskId)}"</strong> go.
        </p>
        <p className="choice-null-note">
          The Null feeds on what is left undecided. With both choices made, it has nothing left to hold, and it fades.
        </p>
        <p className="closing-line" role="status">
          {CLOSING_LINE}
        </p>
        {/* Owner: "where did the tasks go, and can I choose again?" Says it plainly; changes nothing itself. */}
        <ul className="choice-where">
          <li>
            <span className="seal" aria-hidden="true" /> <strong>"{title(completed.protectedTaskId)}"</strong> stays in your{' '}
            <a href={import.meta.env.BASE_URL}>Ledger of Hours</a> with a gold seal: a promise you chose to keep. It works like any other
            task, so finish it when you can.
          </li>
          <li>
            <strong>"{title(completed.releasedTaskId)}"</strong> now rests in the{' '}
            <a href={`${import.meta.env.BASE_URL}archive`}>Hollow Archive</a> as released. Nothing is lost: its history stays in the Chronicle.
          </li>
        </ul>
        {canChooseAgain ? (
          <button type="button" className="choice-again" disabled={!live} onClick={() => { setAgain(true); setOpen(true); }}>
            Make another Conscious Choice
          </button>
        ) : (
          // Owner 2026-12-04: say why the button is gone instead of hiding it silently.
          <p className="choice-none-left" role="note">
            No other choice to make yet. Another Conscious Choice needs two active tasks without a gold seal: one to protect and one
            to release. Add tasks in the <a href={import.meta.env.BASE_URL}>Ledger of Hours</a> to choose again.
          </p>
        )}
      </section>
    );
  }

  if (!open) {
    return (
      <section className="panel conscious-entry" aria-labelledby="choice-heading">
        <p className="choice-kicker">Conscious Choice</p>
        <h2 id="choice-heading">The Conscious Choice</h2>
        <p className="choice-lede">Not everything you carry must follow you.</p>
        <ChoiceIntro />
        <button type="button" id="choice-open" disabled={!live} onClick={() => setOpen(true)}>
          {act === 'II' ? 'Resume the Conscious Choice' : 'Begin the Conscious Choice'}
        </button>
      </section>
    );
  }

  const prompt = act === 'I' ? 'Choose one commitment to protect.' : 'Now choose one commitment to release.';
  const confirmText =
    act === 'I'
      ? 'This commitment will be marked with a gold seal. It remains yours to change later.'
      : 'This commitment will be released. It will no longer be active.';
  const enough = act === 'I' ? active.length >= 2 : eligible.length >= 1;

  return (
    <section className="panel conscious-choice" aria-labelledby="choice-heading" data-act={act}>
      <h2 id="choice-heading">
        The Conscious Choice <span className="choice-act">Act {act}</span>
      </h2>
      {/* What this step means (owner: narrative clarity). Protect is a recorded intention, not a shield. */}
      <div className={`choice-meaning ${act === 'I' ? 'is-protect' : 'is-release'}`}>
        <p className="choice-meaning-name">{act === 'I' ? 'Protect' : 'Release'}</p>
        <p className="choice-meaning-text">
          {act === 'I'
            ? 'Choose a commitment you want to honour and carry into your future.'
            : 'Choose a commitment you no longer wish to carry. Let it go deliberately.'}
        </p>
        <p className="choice-meaning-caption">{act === 'I' ? 'Acknowledge what matters.' : 'Make room for what matters.'}</p>
        {act === 'I' && (
          <p className="choice-meaning-note">
            The gold seal records your intention to keep it. The task stays active and works as before: it can still fall due,
            be postponed or be released later.
          </p>
        )}
      </div>
      {act === 'II' && inProgress && (
        <p className="note">
          Protected: <span className="seal" aria-hidden="true" /> "{title(inProgress.protectedTaskId)}". You can close this and return
          later; the choice waits for you.
        </p>
      )}
      {!enough ? (
        <p className="empty">
          {act === 'I'
            ? 'The Conscious Choice needs at least two active commitments: one to protect and one to release.'
            : 'There is no other active commitment to release right now.'}
        </p>
      ) : (
        <fieldset disabled={!live}>
          <legend>{prompt}</legend>
          {eligible.map((task) => (
            <label key={task.id} className="choice-option">
              <input
                type="radio"
                name="conscious-choice"
                value={task.id}
                checked={selected === task.id}
                onChange={() => {
                  setSelected(task.id);
                  setConfirming(false);
                }}
              />
              <span>
                <strong>{task.title}</strong>
                <span className="meta">
                  {' '}
                  {task.dueAt === undefined ? 'no due date' : `due ${formatDate(task.dueAt)}`}
                  {task.overdue ? ' · overdue' : ''}
                </span>
              </span>
            </label>
          ))}
          {confirming ? (
            <div className="choice-confirm" role="group" aria-label="Confirm">
              <p>{confirmText}</p>
              <p className="choice-significance">
                One commitment to preserve. One commitment to let go. Neither choice erases the past. Both become part of your history.
              </p>
              <button type="button" onClick={confirm}>
                {act === 'I' ? 'Protect this commitment' : 'Release this commitment'}
              </button>
              <button type="button" onClick={() => setConfirming(false)}>
                Not yet
              </button>
            </div>
          ) : (
            <div className="row">
              <button type="button" disabled={!selected} onClick={() => setConfirming(true)}>
                Continue
              </button>
              <button type="button" onClick={() => { reset(); setOpen(false); if (!inProgress) setAgain(false); }}>
                Close
              </button>
            </div>
          )}
        </fieldset>
      )}
    </section>
  );
}
