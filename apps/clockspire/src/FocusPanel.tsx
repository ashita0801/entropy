import type { Command } from '@entropy/contracts';
import type { FocusState, TaskView } from '@entropy/core';
import { useState } from 'react';
import { formatDuration } from './format';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type CommandInput = DistributiveOmit<Command, 'commandId' | 'issuedAt'>;

interface FocusPanelProps {
  readonly focus: FocusState;
  readonly tasks: readonly TaskView[];
  readonly live: boolean;
  readonly newId: () => string;
  readonly send: (input: CommandInput, success: string) => void;
}

/** One open focus session per world. Durations come from recorded start/pause/resume/end events. */
export function FocusPanel({ focus, tasks, live, newId, send }: FocusPanelProps) {
  const [taskId, setTaskId] = useState('');
  const open = focus.sessions.find((s) => s.id === focus.openSessionId);
  const active = tasks.filter((t) => t.status === 'active');
  const total = focus.sessions.reduce((sum, s) => sum + s.focusedMs, 0);
  const title = (id: string | undefined) => tasks.find((t) => t.id === id)?.title;

  return (
    <section className="panel focus" aria-labelledby="focus-heading">
      <h2 id="focus-heading">Focus</h2>
      <fieldset disabled={!live}>
        <legend className="visually-hidden">Focus session</legend>
        {open ? (
          <>
            <p id="focus-status">
              {open.status === 'running' ? 'Focusing' : 'Paused'}
              {open.taskId ? ` on "${title(open.taskId)}"` : ''}: {formatDuration(open.focusedMs)} so far.
            </p>
            <div className="row">
              {open.status === 'running' ? (
                <button type="button" onClick={() => send({ type: 'PauseFocusSession', sessionId: open.id }, 'Focus paused.')}>
                  Pause
                </button>
              ) : (
                <button type="button" onClick={() => send({ type: 'ResumeFocusSession', sessionId: open.id }, 'Focus resumed.')}>
                  Resume
                </button>
              )}
              <button type="button" onClick={() => send({ type: 'EndFocusSession', sessionId: open.id }, 'Focus session ended.')}>
                End session
              </button>
            </div>
          </>
        ) : (
          <div className="row">
            <label htmlFor="focus-task">Focus on</label>
            <select id="focus-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">No particular task</option>
              {active.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                send(
                  { type: 'StartFocusSession', sessionId: newId(), ...(taskId ? { taskId } : {}) },
                  'Focus session started.',
                )
              }
            >
              Start focus
            </button>
          </div>
        )}
      </fieldset>
      <p className="note">
        Recorded focus: {focus.sessions.length} {focus.sessions.length === 1 ? 'session' : 'sessions'}, {formatDuration(total)} in total.
      </p>
    </section>
  );
}
