/**
 * Public entry of @entropy/core, the pure TypeScript temporal engine.
 * It must stay free of DOM and browser APIs, clocks and uncontrolled randomness:
 * time is always passed in (`issuedAt`, `asOf`).
 */
export const CORE_PACKAGE = '@entropy/core';

export { createDemoSeed, DEMO_NOW, resetDemo } from './demo';
export { addUtcCalendarMonths, assertTimeMs, reviewDueAt, SUBSCRIPTION_LEAK_POLICY } from './policy';
export { createEngine, createInMemoryEventStore, type Engine, type EventStore, type SubmitResult } from './engine';
export { decide, type Decision, type EventDraft } from './decide';
export {
  sortEvents,
  stateAt,
  type BudgetState,
  type LedgerEntry,
  type SubscriptionView,
  type TaskStatus,
  type TaskView,
  type WorldState,
} from './state';
