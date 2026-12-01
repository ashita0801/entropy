import { CONTRACTS_PACKAGE, type Command, type Importance } from '@entropy/contracts';
import { CORE_PACKAGE, createEngine, createInMemoryEventStore, type Engine, type TaskView } from '@entropy/core';
import { useReducer, useState, type FormEvent } from 'react';
import { describeEvent, dueAtFromDateInput, formatDate, formatTime, IMPORTANCE_LABELS } from './format';
import { Timeline } from './Timeline';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type CommandInput = DistributiveOmit<Command, 'commandId' | 'issuedAt'>;

export interface AppProps {
  /** Defaults to a new engine over an in-memory store (no persistence in this slice). */
  readonly engine?: Engine;
  /** The app, not core, reads the clock and passes the time in. */
  readonly clock?: () => number;
  readonly newId?: () => string;
}

interface Message {
  readonly kind: 'ok' | 'error';
  readonly text: string;
}

const IMPORTANCE_VALUES: readonly Importance[] = [1, 2, 3];

export function App({ engine: provided, clock = Date.now, newId = () => crypto.randomUUID() }: AppProps) {
  const [engine] = useState(() => provided ?? createEngine(createInMemoryEventStore()));
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [message, setMessage] = useState<Message>();
  const [viewAt, setViewAt] = useState<number>();
  const [title, setTitle] = useState('');
  const [importance, setImportance] = useState<Importance>(2);
  const [due, setDue] = useState('');

  const live = viewAt === undefined;
  const history = engine.history();
  const state = engine.stateAt(live ? clock() : viewAt);
  const times = [...new Set(history.map((event) => event.occurredAt))].sort((a, b) => a - b);
  const active = state.tasks.filter((task) => task.status === 'active');
  const closed = state.tasks.filter((task) => task.status !== 'active');

  function send(input: CommandInput, success: string): boolean {
    const result = engine.submit({ ...input, commandId: newId(), issuedAt: clock() });
    setMessage(result.status === 'rejected' ? { kind: 'error', text: result.reason } : { kind: 'ok', text: success });
    refresh();
    return result.status !== 'rejected';
  }

  function onCreate(event: FormEvent) {
    event.preventDefault();
    const dueAt = dueAtFromDateInput(due);
    const created = send(
      { type: 'CreateTask', taskId: newId(), title, importance, ...(dueAt === undefined ? {} : { dueAt }) },
      `Task "${title.trim()}" created.`,
    );
    if (created) {
      setTitle('');
      setDue('');
    }
  }

  return (
    <main className="app">
      <header>
        <h1>Clockspire</h1>
        <p className="tagline">Tasks and attention. Time does not disappear. It is consumed.</p>
      </header>

      <Timeline times={times} viewAt={viewAt} onChange={setViewAt} />

      {message && (
        <p id="message" className={`message ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <section className="panel" aria-labelledby="new-task-heading">
        <h2 id="new-task-heading">New task</h2>
        <form id="new-task" onSubmit={onCreate}>
          <fieldset disabled={!live}>
            <label htmlFor="task-title">Title</label>
            <input id="task-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            <label htmlFor="task-importance">Importance</label>
            <select
              id="task-importance"
              value={importance}
              onChange={(e) => setImportance(Number(e.target.value) as Importance)}
            >
              {IMPORTANCE_VALUES.map((value) => (
                <option key={value} value={value}>
                  {IMPORTANCE_LABELS[value]}
                </option>
              ))}
            </select>
            <label htmlFor="task-due">Due date (optional)</label>
            <input id="task-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <button type="submit">Add task</button>
          </fieldset>
        </form>
      </section>

      <section className="panel" aria-labelledby="active-heading">
        <h2 id="active-heading">Active tasks ({active.length})</h2>
        {active.length === 0 ? (
          <p className="empty">No active tasks.</p>
        ) : (
          <ul id="active-tasks" className="items">
            {active.map((task) => (
              <ActiveTask key={task.id} task={task} live={live} send={send} />
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="closed-heading">
        <h2 id="closed-heading">Completed and released ({closed.length})</h2>
        <ul id="closed-tasks" className="items">
          {closed.map((task) => (
            <li key={task.id} data-task-id={task.id}>
              <span className="item-title">{task.title}</span>
              <span className={`badge ${task.status}`}>{task.status === 'completed' ? 'Completed' : 'Released'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-labelledby="chronicle-heading">
        <h2 id="chronicle-heading">Chronicle ({state.eventCount} of {history.length} events)</h2>
        <ol id="chronicle" className="chronicle">
          {history
            .filter((event) => event.occurredAt <= state.asOf)
            .map((event) => (
              <li key={event.id}>
                <time>{formatTime(event.occurredAt)}</time> {describeEvent(event)}
              </li>
            ))}
        </ol>
      </section>

      <footer>
        <p data-testid="shared-packages">
          Shared packages: {CONTRACTS_PACKAGE}, {CORE_PACKAGE}
        </p>
        <p>Nothing is saved yet: reloading the page starts an empty log.</p>
      </footer>
    </main>
  );
}

interface ActiveTaskProps {
  readonly task: TaskView;
  readonly live: boolean;
  readonly send: (input: CommandInput, success: string) => boolean;
}

function ActiveTask({ task, live, send }: ActiveTaskProps) {
  return (
    <li data-task-id={task.id} className={task.overdue ? 'overdue' : undefined}>
      <span className="item-title">{task.title}</span>
      {task.dueAt !== undefined && <span className="meta">due {formatDate(task.dueAt)}</span>}
      {task.overdue && <span className="badge overdue">Overdue</span>}
      <select
        aria-label={`Importance of ${task.title}`}
        value={task.importance}
        disabled={!live}
        onChange={(e) =>
          send(
            { type: 'ChangeTaskPriority', taskId: task.id, importance: Number(e.target.value) as Importance },
            `Importance of "${task.title}" changed.`,
          )
        }
      >
        {IMPORTANCE_VALUES.map((value) => (
          <option key={value} value={value}>
            {IMPORTANCE_LABELS[value]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={!live}
        aria-label={`Complete ${task.title}`}
        onClick={() => send({ type: 'CompleteTask', taskId: task.id }, `"${task.title}" completed.`)}
      >
        Complete
      </button>
      <button
        type="button"
        disabled={!live}
        aria-label={`Release ${task.title}`}
        onClick={() => send({ type: 'ReleaseTask', taskId: task.id }, `"${task.title}" released.`)}
      >
        Release
      </button>
    </li>
  );
}
