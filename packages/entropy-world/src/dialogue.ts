/**
 * Tier 4 (owner-approved 2026-12-02): The Null's event-derived presence and the approved,
 * state-driven lines for Tick and Morvex. Pure and deterministic. A line is offered only when the
 * matching state is real; silence (undefined) is a valid result.
 */
import type { DomainEvent } from '@entropy/contracts';
import type { WorldState } from '@entropy/core';
import type { NullPresence, TickCue } from './characters';

/**
 * The Null: `faint` once a complete Conscious Choice exists in this state (an accepted protection
 * and an accepted release of a different task, sharing one choice ID); otherwise `present`.
 * The state is folded from the active generation only, so another generation never counts.
 */
export function consciousChoiceNullPresence(state: WorldState): NullPresence {
  return state.consciousChoices.some((choice) => choice.complete) ? 'faint' : 'present';
}

export const TICK_LINES = Object.freeze({
  concerned: 'That one slipped past. Still yours to decide.',
  alert: 'Tick-tock. Something wants your attention today.',
  idle: 'Quiet hours. I like those.',
  acknowledged: 'Done. I heard the gear click.',
} as const);

export interface TickLines {
  /** Always reflects the persistent state. */
  readonly persistent: string;
  /** A brief, subordinate acknowledgement of an accepted completion; never replaces `persistent`. */
  readonly reaction: string | undefined;
}

export function selectTickLines(cue: TickCue): TickLines {
  return {
    persistent: TICK_LINES[cue.persistentState],
    reaction: cue.transientReaction === 'acknowledged' ? TICK_LINES.acknowledged : undefined,
  };
}

export const MORVEX_LINES = Object.freeze({
  leak: 'This contract has been with you a while, and it is small. Worth a look?',
  costOnly: 'Small, yes. But not old enough to call a leak.',
  ageOnly: 'Time has passed. But this contract is not small.',
  dissolved: 'A contract dissolved, by your hand. I only keep the ledger.',
} as const);

export interface MorvexCueInput {
  readonly state: WorldState;
  /** Pass only a `SubscriptionCancelled` event the engine has just accepted and persisted. */
  readonly newlyAcceptedEvent?: DomainEvent;
}

export interface MorvexCue {
  readonly line: string | undefined;
  readonly key: keyof typeof MORVEX_LINES | undefined;
}

/**
 * In order:
 * 1. `dissolved`: a newly accepted cancellation that the state confirms (subscription cancelled).
 * 2. `leak`: an active subscription meets both D-02 conditions.
 * 3. `costOnly`: an active subscription meets only the cost condition.
 * 4. `ageOnly`: an active subscription meets only the review-age condition.
 * 5. Otherwise silent. Morvex never cancels or decides anything.
 */
export function selectMorvexCue({ state, newlyAcceptedEvent: event }: MorvexCueInput): MorvexCue {
  if (event?.type === 'SubscriptionCancelled' && state.asOf >= event.occurredAt) {
    const sub = state.budget.subscriptions.find((s) => s.id === event.entityId);
    if (sub?.status === 'cancelled') return { key: 'dissolved', line: MORVEX_LINES.dissolved };
  }
  const active = state.budget.subscriptions.filter((s) => s.status === 'active');
  const pick = (key: keyof typeof MORVEX_LINES): MorvexCue => ({ key, line: MORVEX_LINES[key] });
  if (active.some((s) => s.isLeak)) return pick('leak');
  if (active.some((s) => s.costSignal && !s.reviewAgeSignal)) return pick('costOnly');
  if (active.some((s) => s.reviewAgeSignal && !s.costSignal)) return pick('ageOnly');
  return { key: undefined, line: undefined };
}
