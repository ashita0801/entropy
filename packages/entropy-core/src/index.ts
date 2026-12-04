/**
 * Public entry of @entropy/core, the pure TypeScript temporal engine.
 * It must stay free of DOM and browser APIs, clocks and uncontrolled randomness:
 * time is always passed in (`issuedAt`, `asOf`).
 */
export const CORE_PACKAGE = '@entropy/core';

export { createDemoSeed, DEMO_NOW, resetDemo } from './demo';
export { createDecayDemoSeed, DECAY_DEMO_IDS, resetDecayDemo } from './decayDemo';
export { createShowcaseSeed, demoAnchor, resetShowcaseDemo, SHOWCASE_EVENT_COUNT, SHOWCASE_IDS } from './showcase';
export {
  addUtcCalendarMonths,
  assertTimeMs,
  POSTPONE_POLICY,
  postponedDueAt,
  reviewDueAt,
  SUBSCRIPTION_LEAK_POLICY,
} from './policy';
export { createEngine, createInMemoryEventStore, type Engine, type EventStore, type SubmitResult } from './engine';
export { decide, type Decision, type EventDraft } from './decide';
export {
  chargesBetween,
  commitmentCoverageMonths,
  explainEvent,
  lateFeesAt,
  monthlyBudget,
  previewCancellation,
  PRICE_IN_TIME_POLICY,
  project,
  workHours,
  type CancellationPreview,
  type MonthlyBudgetView,
  type EventExplanation,
  type FieldChange,
  type ProjectedCharge,
  type ProjectedLateFee,
  type Projection,
} from './projection';
export {
  RUNWAY_POLICY,
  runwayEstimate,
  type RunwayEstimate,
  type RunwayUnavailable,
  type RunwayUnavailableReason,
  type RunwayView,
} from './runway';
export {
  DECAY_POLICY,
  decayLevel,
  decayOf,
  ghostDiff,
  type Decay,
  type DecayRealm,
  type DecaySignal,
  type DecaySignalKind,
  type GhostChange,
  type GhostChangeKind,
  type GhostDiff,
} from './decay';
export {
  DEFAULT_POLICY_SET,
  diffReplays,
  POLICY_FIELD_LIMITS,
  replayUnderPolicy,
  samePolicy,
  validatePolicySet,
  type PolicyReplay,
  type PolicySet,
  type ReplayDiff,
  type ReplayedBill,
  type ReplayedSubscription,
  type ReplayValue,
} from './policyReplay';
export {
  sortEvents,
  stateAt,
  type BudgetState,
  type ConsciousChoiceView,
  type FocusSessionStatus,
  type FocusSessionView,
  type FocusState,
  type LedgerEntry,
  type ScheduleChange,
  type SubscriptionView,
  type TaskStatus,
  type TaskView,
  type WorldState,
} from './state';
