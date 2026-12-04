import { CONTRACTS_PACKAGE, type Command, type DomainEvent, type Importance } from '@entropy/contracts';
import {
  CORE_PACKAGE,
  decayOf,
  PRICE_IN_TIME_POLICY,
  project,
  stateAt,
  workHours,
  type Engine,
  type TaskView,
} from '@entropy/core';
import { createMemoryWorldClient, type WorldClient } from '@entropy/persistence';
import { AmbientField, DAY_MS, DecayLayer, EngineLens, GhostPanel, LightlessHour, lightlessReveals, Observatory, OBSERVATORY_FUTURE_DAYS, OBSERVATORY_PAST_DAYS, PolicyReplayPanel, timeMode, useWorld, whenSettled, WorldControls } from '@entropy/ui';
import { Place, useLineVoice, usePlaces, useNoticeFade, WorldNav, type PlaceSpec } from '@entropy/ui';
import { playActOnce, StoryDirector, storyEvent, storyState, storyStates, travelThroughStory, type StoryMoment } from '@entropy/ui';
import { PLAIN_MESSAGES, plainReason } from '@entropy/ui';
import './places.css';
import { scrubTarget } from './gesture/swipe';
import { ScrubTester } from './gesture/ScrubTester';
import {
  consciousChoiceNullPresence,
  selectDrifters,
  selectNullCue,
  selectNyxaraCue,
  selectTickCue,
  selectTickLines,
} from '@entropy/world';
import { NyxaraPortrait } from './components/characters/NyxaraPortrait';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CandlePanel } from './CandlePanel';
import { TheNullSilhouette } from './components/characters/TheNullSilhouette';
import { TickCompanion } from './components/characters/TickCompanion';
import { WanderingRaven } from './components/characters/WanderingRaven';
import { NullIntrusion } from './components/characters/NullIntrusion';
import { Threshold } from './components/Threshold';
import { DriftersPanel } from './DriftersPanel';
import { DUE_LABEL, dueState } from './dueState';
import { FocusPanel } from './FocusPanel';
import { HandOfTime } from './HandOfTime';
import { ConsciousChoice } from './ConsciousChoice';
import {
  describeEvent,
  dueAtFromDateInput,
  formatCents,
  formatDate,
  formatLensValue,
  formatTime,
  formatWorkHours,
  IMPORTANCE_LABELS,
  parseAmount,
} from './format';

/** How long Tick shows an acknowledgement before the app clears it (presentation only). */
export const TICK_ACKNOWLEDGE_MS = 4000;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type CommandInput = DistributiveOmit<Command, 'commandId' | 'issuedAt'>;

export interface AppProps {
  /** Where the world is read and written. Defaults to an in-memory client over `engine`. */
  readonly client?: WorldClient;
  /** For an in-memory client only; ignored when `client` is supplied. */
  readonly engine?: Engine;
  /** The app, not core, reads the clock and passes the time in. */
  readonly clock?: () => number;
  readonly newId?: () => string;
  /** Show the local Threshold introduction on first render. Defaults to true. */
  readonly showThreshold?: boolean;
  /** True when served by the integrated host (shared origin with Gilded Abyss). */
  readonly integrated?: boolean;
}

interface Message {
  readonly kind: 'ok' | 'info' | 'error';
  readonly text: string;
}

const IMPORTANCE_VALUES: readonly Importance[] = [1, 2, 3];
/** Stardust over the observatory: warm gold, pale violet and a cool silver. */
const CLOCKSPIRE_DUST = ['243, 220, 166', '217, 184, 255', '190, 205, 220'] as const;

/** The Clockspire's places (URL segments under /clockspire/). Presentation only: no place owns any state. */
/** Voices for Tick's line by the title (entropy-world TICK_LINES). "Done…" reuses the recorded completion line. */
const TICK_LINE_VOICE: Readonly<Record<string, string>> = {
  'That one slipped past. Still yours to decide.': '/voices/tick-line-concerned.mp3',
  'Tick-tock. Something wants your attention today.': '/voices/tick-line-alert.mp3',
  'Quiet hours. I like those.': '/voices/tick-line-idle.mp3',
  'Done. I heard the gear click.': '/voices/tick-completed-1.mp3',
};

const PLACES: readonly PlaceSpec[] = [
  { id: 'sanctum', segment: '', name: 'The Clockspire Sanctum', purpose: 'Write intentions and tend the Ledger of Hours.' },
  { id: 'archive', segment: 'archive', name: 'The Hollow Archive', purpose: 'Completed and released tasks, and the Chronicle.' },
  { id: 'drifters', segment: 'drifters', name: 'The Drifter Grounds', purpose: 'Catch the creatures born of postponed tasks.' },
  { id: 'focus', segment: 'focus', name: 'The Chamber of Focus', purpose: 'The Candle of the Last Hour, and one task given your undivided hour.' },
  { id: 'observatory', segment: 'observatory', name: 'The Observatory of Turning', purpose: 'Walk the one history, past to future.' },
  { id: 'final', segment: 'final-chamber', name: 'The Final Chamber', purpose: 'Face the Null with a conscious choice.' },
];

export function App({
  client: providedClient,
  engine: providedEngine,
  clock = Date.now,
  newId = () => crypto.randomUUID(),
  showThreshold = true,
  integrated = false,
}: AppProps) {
  const [client] = useState(() => providedClient ?? createMemoryWorldClient(providedEngine, clock));
  const { snapshot, events: history } = useWorld(client);
  const [message, setMessage] = useState<Message>();
  // A result message belongs to the place where it happened; it does not follow the visitor around.
  const placeNow = typeof window === 'undefined' ? '' : window.location.pathname;
  useEffect(() => setMessage(undefined), [placeNow]);
  // The note fades by itself after a few seconds instead of staying until the next one.
  const notice = useNoticeFade(message);
  // Counts every message shown (data-note on #message), so the same mistake twice sounds twice.
  const [noteSeq, setNoteSeq] = useState(0);
  useEffect(() => {
    if (message) setNoteSeq((n) => n + 1);
  }, [message]);
  const [viewAt, setViewAt] = useState<number>();
  const [selected, setSelected] = useState<string>();
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [title, setTitle] = useState('');
  const [importance, setImportance] = useState<Importance>(2);
  const [due, setDue] = useState('');
  const [bill, setBill] = useState('');
  // The Threshold greets you at the realm's entrance only; a direct link to a deeper place opens that place.
  const [thresholdOpen, setThresholdOpen] = useState(
    // Not after the Prologue: the visitor has already met Nyxara and chosen to enter, so the Sanctum opens directly.
    () =>
      showThreshold &&
      (typeof window === 'undefined' || !window.location.pathname.startsWith(import.meta.env.BASE_URL) || window.location.pathname === import.meta.env.BASE_URL) &&
      (typeof localStorage === 'undefined' || localStorage.getItem('entropy.prologue') !== 'seen'),
  );
  const [instrument, setInstrument] = useState<'task' | 'candle' | 'focus'>('task');
  // In tests every place renders at once, so one document still holds every control.
  const places = usePlaces(PLACES, import.meta.env.BASE_URL, { showAll: import.meta.env.MODE === 'test' });
  // Owner: little glowing stars and motes all over the Clockspire (cool blue-white), from the host.
  useEffect(() => {
    if (places.showAll || document.querySelector('script[data-glimmers]')) return;
    const g = document.createElement('script');
    g.src = '/glimmers.js';
    g.dataset.glimmers = 'spire';
    document.head.appendChild(g);
  }, [places.showAll]);
  /** The latest Hand of Time catch; `key` lets the same Drifter be caught twice in a row. */
  const [gestureCatch, setGestureCatch] = useState<{ taskId: string; key: number }>();
  /** The event of the latest accepted CompleteTask, shown by Tick until cleared. Never touches domain state. */
  const [acknowledged, setAcknowledged] = useState<DomainEvent>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const ready = snapshot.status === 'ready';
  const now = clock();
  const mode = timeMode(viewAt, now);
  const live = mode === 'now';
  const asOf = viewAt ?? now;
  // Past and now: recorded state. Future: a projection from the same events (nothing appended).
  const projection = useMemo(
    () => (mode === 'future' ? project(history, { fromAsOf: now, toAsOf: asOf }) : undefined),
    [mode, history, now, asOf],
  );
  const state = projection ? projection.at : stateAt(history, asOf);
  const active = state.tasks.filter((task) => task.status === 'active');
  const closed = state.tasks.filter((task) => task.status !== 'active');
  const drifters = selectDrifters(state);
  const lateFees = projection?.lateFees ?? [];
  // A historical or projected view never shows a new acknowledgement.
  const tick = selectTickCue(live && acknowledged ? { state, newlyAcceptedEvent: acknowledged } : { state });
  const tickLines = selectTickLines(tick);
  // Owner: Tick's line by the title is spoken too (file per line; until recorded, words only).
  const tickSaying = tickLines.reaction ?? tickLines.persistent;
  useLineVoice(tickSaying, TICK_LINE_VOICE[tickSaying ?? '']);
  // Nyxara in the scene: curious in a recorded past, serious while inspecting an event (approved rules).
  const nyxara = selectNyxaraCue({
    state,
    scene: 'ambient',
    historicalView: mode === 'past',
    inspectingHistoricalEvent: selected !== undefined,
  });
  // The Null: owner-approved resolver, derived only from recorded Conscious Choice events.
  const theNull = selectNullCue({ state, resolvePresence: consciousChoiceNullPresence });

  // Story: real states only, in the recorded present (never a past or projected view).
  const dueSoon = live && active.some((t) => t.dueAt !== undefined && !t.overdue && t.dueAt - now <= 86_400_000);
  const overdue = live && active.some((t) => t.overdue);
  const choiceComplete = live && state.consciousChoices.some((c) => c.complete);
  const choiceOpen = live && !choiceComplete && active.length >= 2;
  useEffect(() => {
    const truths: StoryMoment[] = [];
    if (dueSoon) truths.push('deadline-within-24h');
    if (overdue) truths.push('task-overdue');
    if (live && !dueSoon && !overdue) truths.push('tasks-quiet');
    if (mode === 'past') truths.push('view-past');
    if (mode === 'future') truths.push('view-future');
    if (choiceOpen) truths.push('choice-in-progress');
    if (choiceComplete) truths.push('choice-complete');
    if (live && drifters.length > 0) truths.push('drifters-present');
    storyStates(truths);
  }, [live, mode, dueSoon, overdue, choiceOpen, choiceComplete, drifters.length]);

  useEffect(() => {
    if (!acknowledged) return undefined;
    const timer = setTimeout(() => setAcknowledged(undefined), TICK_ACKNOWLEDGE_MS);
    return () => clearTimeout(timer);
  }, [acknowledged]);

  /**
   * Submits through the world client. `onAccepted` runs only when a new event was accepted and
   * persisted. Duplicates get neutral feedback, never success; a stale view is reloaded, not retried.
   */
  function submit(command: Command, success: string, onAccepted?: () => void): void {
    whenSettled(client.submit(command), (result) => {
      setMessage(
        result.status === 'accepted'
          ? { kind: 'ok', text: success }
          : result.status === 'duplicate'
            ? { kind: 'info', text: 'Already recorded. Nothing new was added.' }
            : result.status === 'stale-generation'
              ? { kind: 'error', text: 'This view was out of date: another tab changed the world. It now shows the current world, and your action was not applied.' }
              : { kind: 'error', text: plainReason(result.reason) },
      );
      // Only an accepted completion is acknowledged; duplicates and rejections clear it.
      setAcknowledged(result.status === 'accepted' && result.event.type === 'TaskCompleted' ? result.event : undefined);
      if (result.status === 'accepted') {
        setFresh((ids) => new Set(ids).add(result.event.id));
        onAccepted?.();
        // characters react only to accepted events; "again?" only for a task that was already postponed
        const before = 'taskId' in command ? state.tasks.find((t) => t.id === command.taskId) : undefined;
        storyEvent(result.event.type, { repeat: (before?.postponementCount ?? 0) >= 1 });
        // the first task really written in this tab: the film of the Ledger of Hours, Importance and the Dial (scenes 4–6)
        if (result.event.type === 'TaskCreated') {
          const back = window.location.pathname;
          window.setTimeout(() => playActOnce('ledger', back), 700);
        }
      } else if (result.status !== 'duplicate' && result.status !== 'stale-generation') {
        storyState('rejected');
      }
    });
  }

  function send(input: CommandInput, success: string, onAccepted?: () => void): void {
    submit({ ...input, commandId: newId(), issuedAt: clock() } as Command, success, onAccepted);
  }

  function postpone(task: TaskView) {
    send({ type: 'PostponeTask', taskId: task.id }, `"${task.title}" postponed by a day.`);
  }

  const worldControls = (
    <WorldControls
      client={client}
      snapshot={snapshot}
      integrated={integrated}
      otherRealm="Gilded Abyss"
      onResult={(kind, text) => {
        setAcknowledged(undefined);
        setViewAt(undefined);
        setSelected(undefined);
        setMessage({ kind, text });
      }}
    />
  );

  function changeView(next: number | undefined) {
    setAcknowledged(undefined);
    setViewAt(next);
    if (next === undefined) setSelected(undefined);
  }

  function selectEvent(event: DomainEvent | undefined) {
    setAcknowledged(undefined);
    setSelected(event?.id);
    // Inspecting a bead shows the world exactly as it was at that event (read-only).
    setViewAt(event?.occurredAt);
  }

  function closeThreshold() {
    setThresholdOpen(false);
    headingRef.current?.focus();
  }

  function onCreate(event: FormEvent) {
    event.preventDefault();
    const dueAt = dueAtFromDateInput(due);
    const billCents = bill.trim() === '' ? undefined : parseAmount(bill);
    // A form check refuses exactly as an engine rejection does: message, no acknowledgement, story told.
    const refuse = (text: string) => {
      setMessage({ kind: 'error', text });
      setAcknowledged(undefined);
      storyState('rejected');
    };
    if (title.trim() === '') return refuse(PLAIN_MESSAGES.title);
    if (bill.trim() !== '' && billCents === undefined) return refuse('Enter a bill amount such as 12 or 12.50, or leave it empty.');
    if (billCents !== undefined && dueAt === undefined) return refuse(PLAIN_MESSAGES.billNeedsDate);
    send(
      {
        type: 'CreateTask',
        taskId: newId(),
        title,
        importance,
        ...(dueAt === undefined ? {} : { dueAt }),
        ...(billCents === undefined ? {} : { bill: { amountCents: billCents } }),
      },
      `Task "${title.trim()}" created.`,
      () => {
        setTitle('');
        setDue('');
        setBill('');
      },
    );
  }

  return (
    <main
      className={`app time-${mode}${state.consciousChoices.some((c) => c.complete) ? ' choice-complete' : ''}`}
      data-time-mode={mode}
      data-place={places.current.id}
    >
      {!places.showAll && <WorldNav realm="clockspire" places={places} />}
      {!places.showAll && <StoryDirector realm="clockspire" place={places.current.id} />}
      <div className="world-backdrop" aria-hidden="true">
        <span className="backdrop-art" />
        <span className="backdrop-rings" />
        <span className="backdrop-dust" />
      </div>
      <AmbientField dust={CLOCKSPIRE_DUST} spark="160, 240, 255" drift="fall" />
      {/* Owner: one main character per place, little movement. The wandering crow and the Null's
          surprise visits were extra motion on every page; the Null now comes only in the Final Chamber. */}
      {places.showAll && <WanderingRaven />}
      <NullIntrusion presence={theNull.presence} armed={!thresholdOpen && (places.showAll || places.current.id === 'final')} neglect={tick.persistentState === 'concerned'} />
      {/* Away from the Sanctum, each place names itself; the Sanctum keeps the full scene below. */}
      {!places.showAll && places.current.id !== 'sanctum' && (
        <header className={`place-header place-header-${places.current.id}`}>
          <p className="realm-kicker">THE CLOCKSPIRE</p>
          <h1>{places.current.name}</h1>
          <p className="tagline">{places.current.purpose}</p>
          {/* Owner: Tick moves around every Clockspire page; here he perches by the title and flies to the panels. */}
          <TickCompanion
            key={places.current.id}
            persistentState={tick.persistentState}
            transientReaction={tick.transientReaction}
            present={!thresholdOpen}
            speakKey={tickLines.persistent}
            className="place-tick"
          />
        </header>
      )}
      <Place at="sanctum" places={places}>
      {/* The realm as one scene: Nyxara stands in the clockwork cathedral, Tick keeps watch beside her. */}
      <header className="app-header realm-scene">
        <div className="app-title">
          <p className="realm-kicker">ENTROPY</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Clockspire
          </h1>
          <p className="tagline">Tasks and attention. Time does not disappear. It is consumed.</p>
          <div className="tick-speech">
            <p className="tick-line" data-testid="tick-line">
              {tickLines.persistent}
            </p>
            {tickLines.reaction && (
              <p className="tick-reaction" role="status" data-testid="tick-reaction">
                {tickLines.reaction}
              </p>
            )}
          </div>
        </div>
        <div className="scene-cast">
          {/* Tick is the Sanctum's one character; Nyxara and the Null stay out of this scene (they speak in the story). */}
          {places.showAll && !thresholdOpen && (
            <NyxaraPortrait
              expression={nyxara.expression}
              isHistoricalSnapshot={mode === 'past'}
              className="scene-nyxara"
            />
          )}
          <TickCompanion
            persistentState={tick.persistentState}
            transientReaction={tick.transientReaction}
            present={!thresholdOpen}
            speakKey={tickLines.persistent}
            className="scene-tick"
          />
          {places.showAll && <TheNullSilhouette presence={theNull.presence} className="null-ambient" />}
        </div>
      </header>
      </Place>

      {thresholdOpen && <Threshold state={state} onEnter={closeThreshold} onSkip={closeThreshold} />}

      {/* The demo / world buttons are tools, not part of the Sanctum: in the browser they live in a
          folded "World tools" drawer at the foot of the page (tests keep them here). */}
      {places.showAll && <Place at="sanctum" places={places}>{worldControls}</Place>}

      <Place at="observatory" places={places}>
      <Observatory now={now} viewAt={viewAt} onChange={changeView} formatTime={formatTime} />
      <DecayLayer decay={decayOf(state, 'clockspire')} projected={mode === 'future'} realm="clockspire" />
      <GhostPanel events={history} now={now} viewAt={asOf} formatTime={formatTime} formatCents={formatCents} realm="clockspire" />
      <LightlessHour reveals={lightlessReveals(state, 'clockspire', formatCents)} realmName="Clockspire" />
      </Place>

      <Place at="final" places={places}>
      {!places.showAll && (
        <div className="final-null">
          <TheNullSilhouette presence={theNull.presence} className="null-final" />
        </div>
      )}
      <ConsciousChoice state={state} live={live && ready} newId={newId} clock={clock} submit={submit} />
      </Place>

      {message && notice !== 'gone' && (
        <p id="message" data-note={noteSeq} className={`message ${message.kind}${notice === 'leaving' ? ' leaving' : ''}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <Place at="sanctum" places={places}>
      <div className="realm-grid">
        <div className="realm-column">
          <div className="panel instruments">
          <div className="instrument-tabs" role="tablist" aria-label="Instruments">
            {(
              [
                ['task', 'New task'],
                // The candle and Focus live in the Chamber of Focus; these tabs stay only for the single-document test view.
                ...(places.showAll ? ([['candle', 'Candle'], ['focus', 'Focus']] as const) : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={instrument === key}
                aria-controls={`instrument-${key}`}
                className={instrument === key ? 'active' : ''}
                onClick={() => setInstrument(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="instrument-task" aria-labelledby="tab-task" hidden={instrument !== 'task'}>
          <section className="panel" aria-labelledby="new-task-heading">
            <h2 id="new-task-heading">New task</h2>
            <form id="new-task" onSubmit={onCreate}>
              <fieldset disabled={!live || !ready}>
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
                <label htmlFor="task-bill">Bill amount (optional, needs a due date)</label>
                <input id="task-bill" inputMode="decimal" value={bill} onChange={(e) => setBill(e.target.value)} />
              {!places.showAll && (
                <p className="field-note">
                  Price in Time uses illustrative values: {formatCents(PRICE_IN_TIME_POLICY.hourlyValueCents)} per work-hour and a{' '}
                  {formatCents(PRICE_IN_TIME_POLICY.lateFeeCents)} flat late fee.
                </p>
              )}
                <button type="submit">Add task</button>
              </fieldset>
            </form>
          </section>

          </div>
          {places.showAll && (
            <div role="tabpanel" id="instrument-candle" aria-labelledby="tab-candle" hidden={instrument !== 'candle'}>
              <CandlePanel eligible={active.filter((t) => t.dueAt !== undefined)} live={live} postpone={postpone} />
            </div>
          )}
          {places.showAll && (
            <div role="tabpanel" id="instrument-focus" aria-labelledby="tab-focus" hidden={instrument !== 'focus'}>
              <FocusPanel focus={state.focus} tasks={state.tasks} live={live} newId={newId} send={send} />
            </div>
          )}
          </div>
        </div>

        <div className="realm-column realm-main">
          <section className="panel tasks-panel" aria-labelledby="active-heading">
            <div className="tasks-main">
              <p className="ledger-kicker">The Ledger of Hours</p>
              <h2 id="active-heading">Active tasks ({active.length})</h2>
              {active.length === 0 ? (
                <p className="empty">No active tasks.</p>
              ) : (
                <ul id="active-tasks" className="items">
                  {active.map((task) => (
                    <ActiveTask
                      key={task.id}
                      task={task}
                      asOf={asOf}
                      live={live}
                      send={send}
                      postpone={postpone}
                      onDrifters={places.showAll ? undefined : () => travelThroughStory('/clockspire/drifters', 'clockspire') || places.go('drifters')}
                    />
                  ))}
                </ul>
              )}
              {lateFees.length > 0 && (
                <div className="projected-fees" data-testid="projected-fees">
                  <h3>Projected late fees at this time</h3>
                  <ul>
                    {lateFees.map((fee) => (
                      <li key={fee.taskId}>
                        {fee.title}: {formatCents(fee.feeCents)} flat fee ({formatWorkHours(fee.feeWorkHours)}). Projected
                        only, never recorded as an expense.
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
      </Place>

      {!places.showAll && (
        <Place at="focus" places={places}>
          <div className="place-stage place-stage-focus">
            {/* The Candle of the Last Hour (postpone one task by a day, by breath or click) stands beside Focus. */}
            <CandlePanel eligible={active.filter((t) => t.dueAt !== undefined)} live={live} postpone={postpone} />
            <FocusPanel focus={state.focus} tasks={state.tasks} live={live} newId={newId} send={send} />
          </div>
        </Place>
      )}

      {/* The Drifters live only in the Drifter Grounds (owner): they no longer roam the other places. */}
      <Place at="drifters" places={places}>
      <div className={`place-stage place-stage-drifters${places.current.id === 'drifters' || places.showAll ? '' : ' drifters-away'}`}>
          <DriftersPanel
            drifters={drifters}
            live={live}
            caughtByGesture={gestureCatch?.taskId}
            gestureCatchKey={gestureCatch?.key}
            newId={newId}
            clock={clock}
            submit={submit}
          />
          <HandOfTime
            drifters={drifters}
            live={live}
            onCatch={(taskId) => setGestureCatch((previous) => ({ taskId, key: (previous?.key ?? 0) + 1 }))}
            onScrub={(intent) => changeView(scrubTarget(viewAt, now, intent, OBSERVATORY_PAST_DAYS * DAY_MS, OBSERVATORY_FUTURE_DAYS * DAY_MS))}
          />
      </div>
      </Place>

      <Place at="observatory" places={places}>
          {/* Owner: the camera swipe that turns the days, offered here with clear steps (asks before using the camera). */}
          {!places.showAll && (
            <HandOfTime
              purpose="time"
              viewing={mode === 'now' ? 'today (now)' : `${formatTime(viewAt ?? now)}${mode === 'future' ? ', projected' : ', recorded past'}`}
              drifters={[]}
              live={live}
              onCatch={() => undefined}
              onScrub={(intent) => changeView(scrubTarget(viewAt, now, intent, OBSERVATORY_PAST_DAYS * DAY_MS, OBSERVATORY_FUTURE_DAYS * DAY_MS))}
            />
          )}
          <ScrubTester onScrub={(intent) => changeView(scrubTarget(viewAt, now, intent, OBSERVATORY_PAST_DAYS * DAY_MS, OBSERVATORY_FUTURE_DAYS * DAY_MS))} />
      </Place>

      <Place at="archive" places={places}>
      <div className="place-stage place-stage-archive">
          {/* Owner: Nyxara lives in the Archive now, no card, just her and her animation. */}
          {!places.showAll && (
            <NyxaraPortrait expression={nyxara.expression} isHistoricalSnapshot={mode === 'past'} className="archive-nyxara" />
          )}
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
      </div>
      </Place>

      <Place at="observatory" places={places}>
      <EngineLens
        events={history}
        asOf={asOf}
        selectedId={selected}
        onSelect={selectEvent}
        freshIds={fresh}
        projected={[
          ...(projection?.charges ?? []).map((c) => ({ key: `${c.subscriptionId}-${c.index}`, at: c.chargeAt, label: `${c.name} charge ${formatCents(c.amountCents)}` })),
          ...lateFees.map((f) => ({ key: `fee-${f.taskId}`, at: asOf, label: `late fee on ${f.title} ${formatCents(f.feeCents)}` })),
        ]}
        describe={describeEvent}
        formatTime={formatTime}
        formatValue={formatLensValue}
      />
      <PolicyReplayPanel events={history} asOf={asOf} describe={describeEvent} formatTime={formatTime} formatCents={formatCents} onSelectEvent={selectEvent} />
      </Place>

      <Place at="archive" places={places}>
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
      </Place>

      {/* The Decay reaches every place of the realm (owner brief): the same derived state as the
          Observatory's, shown here as the atmosphere plus the small Condition of the Realm. */}
      {!places.showAll && places.current.id !== 'observatory' && (
        <DecayLayer decay={decayOf(state, 'clockspire')} projected={mode === 'future'} realm="clockspire" />
      )}

      {!places.showAll && <WorldNav realm="clockspire" places={places} part="doorways" />}
      {!places.showAll && places.current.id === 'sanctum' && (
        <details className="world-tools">
          <summary>World tools</summary>
          {worldControls}
          <p className="note">
            {snapshot.mode === 'shared' ? 'Saved in this browser only (IndexedDB). Nothing is uploaded.' : 'Nothing is saved: reloading the page starts an empty log.'}
          </p>
        </details>
      )}

      {/* Owner: no technical footer on the page. The storage note now sits with the world tools, the
          Price in Time note under the bill field; the full footer stays only for tests (showAll). */}
      {places.showAll && <footer>
        <p data-testid="shared-packages">
          Shared packages: {CONTRACTS_PACKAGE}, {CORE_PACKAGE}
        </p>
        <p>
          {snapshot.mode === 'shared'
            ? 'Saved in this browser only (IndexedDB). Nothing is uploaded.'
            : 'Nothing is saved: reloading the page starts an empty log.'}
        </p>
        <p>
          Price in Time uses illustrative values: {formatCents(PRICE_IN_TIME_POLICY.hourlyValueCents)} per work-hour and a{' '}
          {formatCents(PRICE_IN_TIME_POLICY.lateFeeCents)} flat late fee.
        </p>
      </footer>}
    </main>
  );
}

interface ActiveTaskProps {
  readonly task: TaskView;
  readonly asOf: number;
  readonly live: boolean;
  readonly send: (input: CommandInput, success: string, onAccepted?: () => void) => void;
  readonly postpone: (task: TaskView) => void;
  /** Go to the Drifter Grounds (the world view only; absent in the single-document test view). */
  readonly onDrifters?: (() => void) | undefined;
}

function ActiveTask({ task, asOf, live, send, postpone, onDrifters }: ActiveTaskProps) {
  const [rescheduling, setRescheduling] = useState(false);
  const [date, setDate] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(task.title);
  const state = dueState(task, asOf);
  return (
    <li data-task-id={task.id} className={['task-card', task.overdue ? 'overdue' : '', `due-${state}`].filter(Boolean).join(' ')}>
      <div className="task-head">
        <span className="item-title">
          {task.protected && <span className="seal" role="img" aria-label="Gold seal: protected in the Conscious Choice" />}
          {task.title}
        </span>
        <span className="task-meta">
          {task.dueAt !== undefined && <span className="meta">due {formatDate(task.dueAt)}</span>}
          {task.overdue ? (
            <span className="badge overdue">Overdue</span>
          ) : (
            state !== 'unscheduled' && state !== 'upcoming' && <span className={`badge ${state}`}>{DUE_LABEL[state]}</span>
          )}
          <span className={`badge importance-${task.importance}`}>{IMPORTANCE_LABELS[task.importance]}</span>
          {/* A postponed task stays in the ledger AND is a Drifter (DEC-03/04): say so, and lead to it. */}
          {task.postponementCount > 0 && onDrifters && (
            <a
              className="badge drifter-badge"
              href="/clockspire/drifters"
              title="This task is a Drifter: decide in the Drifter Grounds whether to restore, reschedule or release it."
              onClick={(e) => {
                e.preventDefault();
                onDrifters();
              }}
            >
              Drifter · postponed {task.postponementCount}×
            </a>
          )}
          {task.bill && (
            <span className="meta bill">
              bill {formatCents(task.bill.amountCents)} ({formatWorkHours(workHours(task.bill.amountCents))})
            </span>
          )}
        </span>
      </div>
      <div className="task-actions">
        <button
          type="button"
          className="primary"
          disabled={!live}
          aria-label={`Complete ${task.title}`}
          onClick={() => send({ type: 'CompleteTask', taskId: task.id }, `"${task.title}" completed.`)}
        >
          Complete
        </button>
        {task.dueAt !== undefined && (
          <button type="button" disabled={!live} aria-label={`Postpone ${task.title}`} onClick={() => postpone(task)}>
            Postpone
          </button>
        )}
        <details className="task-more">
          <summary aria-label={`More actions for ${task.title}`}>More</summary>
          <div className="task-more-body">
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
        aria-label={`Reschedule ${task.title}`}
        aria-expanded={rescheduling}
        onClick={() => setRescheduling((open) => !open)}
      >
        Reschedule
      </button>
      <button
        type="button"
        disabled={!live}
        aria-label={`Rename ${task.title}`}
        aria-expanded={renaming}
        onClick={() => {
          setTitle(task.title);
          setRenaming((open) => !open);
        }}
      >
        Rename
      </button>
      <button
        type="button"
        disabled={!live}
        aria-label={`Release ${task.title}`}
        onClick={() => send({ type: 'ReleaseTask', taskId: task.id }, `"${task.title}" released.`)}
      >
        Release
      </button>
          </div>
        </details>
      </div>
      {renaming && (
        <form
          className="reschedule"
          onSubmit={(e) => {
            e.preventDefault();
            send({ type: 'RenameTask', taskId: task.id, title }, `"${task.title}" renamed to "${title.trim()}".`, () => setRenaming(false));
          }}
        >
          <input
            aria-label={`New title for ${task.title}`}
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" disabled={!live || title.trim() === ''}>
            Save title
          </button>
          <button type="button" onClick={() => setRenaming(false)}>
            Cancel
          </button>
        </form>
      )}
      {rescheduling && (
        <span className="reschedule">
          <input
            type="date"
            aria-label={`New due date for ${task.title}`}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <button
            type="button"
            disabled={!live || date === ''}
            onClick={() => {
              const dueAt = dueAtFromDateInput(date);
              if (dueAt === undefined) return;
              send({ type: 'RescheduleTask', taskId: task.id, dueAt }, `"${task.title}" rescheduled.`, () => {
                setRescheduling(false);
                setDate('');
              });
            }}
          >
            Save date
          </button>
        </span>
      )}
    </li>
  );
}
