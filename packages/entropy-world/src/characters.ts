/**
 * First-wave character cues: Nyxara, Tick and The Null.
 *
 * Pure, deterministic selectors. Every input is passed in explicitly: the world
 * state (already folded at the caller's chosen time), the scene and the view mode.
 * Nothing here reads a clock, randomness, the DOM or any UI library, and nothing
 * here mutates its inputs. Cues describe how a character should present; they
 * never change domain state.
 */
import type { DomainEvent } from '@entropy/contracts';
import type { WorldState } from '@entropy/core';

export type NyxaraExpression = 'neutral' | 'curious' | 'concerned' | 'pleased' | 'serious';
/** Tick's persistent condition, derived from task state at `asOf`. */
export type TickPersistentState = 'idle' | 'alert' | 'concerned';
/** Tick's short-lived reaction to a newly accepted completion. Independent of the persistent state. */
export type TickTransientReaction = 'none' | 'acknowledged';
export type NullPresence = 'faint' | 'present' | 'defined';

/** Where Nyxara is being shown. Chosen by the app, never inferred here. */
export type NyxaraScene = 'threshold' | 'observatory' | 'ambient';

/** Owner-approved dialogue (2026-12-01). The only approved line in the first wave. */
export const NYXARA_THRESHOLD_LINE_KEY = 'nyxara.threshold.arrival';
export const NYXARA_THRESHOLD_LINE =
  'You have arrived at the edge of the Turning. Tell me, wanderer… what have you done with your hours?';

export interface NyxaraCueInput {
  readonly state: WorldState;
  readonly scene: NyxaraScene;
  /** True when the app is showing a recorded past state rather than now. */
  readonly historicalView: boolean;
  /** True when the visitor has explicitly opened one historical event for inspection. */
  readonly inspectingHistoricalEvent?: boolean;
}

export interface NyxaraCue {
  readonly expression: NyxaraExpression;
  /** The approved Threshold line is offered only in the Threshold scene. */
  readonly thresholdLineAvailable: boolean;
  readonly dialogueKey: typeof NYXARA_THRESHOLD_LINE_KEY | null;
  readonly dialogueText: typeof NYXARA_THRESHOLD_LINE | null;
}

/**
 * Rules, in order:
 * 1. Historical view with an explicitly inspected event: `serious`.
 * 2. Historical view: `curious`.
 * 3. Otherwise `neutral`. No other expression rule is approved yet, so
 *    `concerned` and `pleased` are never selected by this version.
 * Dialogue: the approved Threshold line in the `threshold` scene only.
 */
export function selectNyxaraCue(input: NyxaraCueInput): NyxaraCue {
  const expression: NyxaraExpression = input.historicalView
    ? input.inspectingHistoricalEvent === true
      ? 'serious'
      : 'curious'
    : 'neutral';
  const threshold = input.scene === 'threshold';
  return {
    expression,
    thresholdLineAvailable: threshold,
    dialogueKey: threshold ? NYXARA_THRESHOLD_LINE_KEY : null,
    dialogueText: threshold ? NYXARA_THRESHOLD_LINE : null,
  };
}

/** Default "due soon" horizon for Tick's `alert`: 24 hours, in ms. */
export const TICK_DUE_SOON_HORIZON_MS = 24 * 60 * 60 * 1000;

export interface TickCueInput {
  readonly state: WorldState;
  /**
   * The event of a command the engine has just accepted. The caller passes it
   * only when `submit` returned `status === 'accepted'`; a duplicate or a
   * rejection must never be passed.
   */
  readonly newlyAcceptedEvent?: DomainEvent;
  /** Defaults to `TICK_DUE_SOON_HORIZON_MS`. Must be a finite number >= 0. */
  readonly dueSoonHorizonMs?: number;
}

/**
 * Tick has two independent dimensions (owner directive, 2026-12-02):
 * - `persistentState`, derived from the task state at `state.asOf`;
 * - `transientReaction`, a short acknowledgement of a newly accepted completion.
 * The reaction never replaces or hides the persistent state.
 */
export interface TickCue {
  readonly persistentState: TickPersistentState;
  readonly transientReaction: TickTransientReaction;
}

/**
 * Persistent state, in order:
 * 1. `concerned`: any active task is overdue (`asOf > dueAt`).
 * 2. `alert`: any active task with `dueAt >= asOf` and `dueAt - asOf <= dueSoonHorizonMs`
 *    (due now or due soon).
 * 3. Otherwise `idle`.
 *
 * Transient reaction: `acknowledged` only when `newlyAcceptedEvent` is a `TaskCompleted`
 * event, `state.asOf >= occurredAt`, and that task is completed in `state`; otherwise `none`.
 * No risk score or importance threshold is used.
 */
export function selectTickCue(input: TickCueInput): TickCue {
  const { state, newlyAcceptedEvent: event } = input;
  const horizon = input.dueSoonHorizonMs ?? TICK_DUE_SOON_HORIZON_MS;
  if (!Number.isFinite(horizon) || horizon < 0) {
    throw new RangeError('dueSoonHorizonMs must be a finite number >= 0.');
  }

  let transientReaction: TickTransientReaction = 'none';
  if (event?.type === 'TaskCompleted' && state.asOf >= event.occurredAt) {
    const task = state.tasks.find((candidate) => candidate.id === event.entityId);
    if (task?.status === 'completed') transientReaction = 'acknowledged';
  }

  const active = state.tasks.filter((task) => task.status === 'active');
  const dueSoon = active.some(
    (task) => task.dueAt !== undefined && task.dueAt >= state.asOf && task.dueAt - state.asOf <= horizon,
  );
  const persistentState: TickPersistentState = active.some((task) => task.overdue)
    ? 'concerned'
    : dueSoon
      ? 'alert'
      : 'idle';
  return { persistentState, transientReaction };
}

/**
 * Supplies The Null's presence from state. No resolver is approved yet: the
 * Null's state mechanics are an open decision, so the app passes none.
 */
export type NullPresenceResolver = (state: WorldState) => NullPresence;

export interface NullCueInput {
  readonly state: WorldState;
  readonly resolvePresence?: NullPresenceResolver;
}

export interface NullCue {
  readonly presence: NullPresence;
}

/** `faint` unless an explicit resolver is supplied. No thresholds are invented here. */
export function selectNullCue(input: NullCueInput): NullCue {
  return { presence: input.resolvePresence ? input.resolvePresence(input.state) : 'faint' };
}
