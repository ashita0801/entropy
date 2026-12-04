import type { DomainEvent } from '@entropy/contracts';
import { addUtcCalendarMonths, assertTimeMs } from './policy';
import { sortEvents, stateAt, type SubscriptionView, type TaskView, type WorldState } from './state';

/**
 * Price in Time (Option B, owner-approved 2026-12-02). Illustrative MVP values; no event sets them.
 * - Work-hours = amount cents / hourly value cents (full precision; display rounds to one decimal).
 * - One flat late fee per qualifying bill: task explicitly billed, still active at the target time,
 *   and `targetAsOf > dueAt`. No compounding. Projection only: never an ExpenseAdded event.
 */
export const PRICE_IN_TIME_POLICY = Object.freeze({
  id: 'price-in-time',
  version: 1,
  hourlyValueCents: 2_500,
  lateFeeCents: 1_500,
} as const);

/** Amount expressed in work-hours at the policy's hourly value. Full precision. */
export function workHours(amountCents: number): number {
  return amountCents / PRICE_IN_TIME_POLICY.hourlyValueCents;
}

/**
 * Recurring charge schedule (owner-approved 2026-12-02): anchored at `SubscriptionAdded.occurredAt`;
 * charge k is k UTC calendar months after the anchor, each clamped independently to the last valid
 * day of its month; charges stop once cancellation has taken effect. Charges are derived, never events.
 */
export interface ProjectedCharge {
  readonly subscriptionId: string;
  readonly name: string;
  readonly amountCents: number;
  readonly chargeAt: number;
  /** 1 for the first charge after the anchor. */
  readonly index: number;
}

export interface ProjectedLateFee {
  readonly taskId: string;
  readonly title: string;
  readonly billCents: number;
  readonly dueAt: number;
  readonly feeCents: number;
  readonly feeWorkHours: number;
}

export interface Projection {
  /** Factual state from real events, evaluated at `fromAsOf`. */
  readonly from: WorldState;
  /**
   * State at `toAsOf` from the same real events only: time-derived values (overdue, review-age,
   * leak) are evaluated at `toAsOf`. No hypothetical event is added to any log.
   */
  readonly at: WorldState;
  readonly hypothetical: true;
  /** Recurring charges falling in `(fromAsOf, toAsOf]`. */
  readonly charges: readonly ProjectedCharge[];
  /** Late fees that would apply at `toAsOf` if nothing changes. */
  readonly lateFees: readonly ProjectedLateFee[];
  /** Charges plus late fees in the window. Not deducted from the recorded balance. */
  readonly projectedOutflowCents: number;
}

/** Charges for one subscription in `(after, until]`, given the factual state known now. */
export function chargesBetween(sub: SubscriptionView, after: number, until: number): ProjectedCharge[] {
  const charges: ProjectedCharge[] = [];
  for (let index = 1; index < 1_000; index += 1) {
    const chargeAt = addUtcCalendarMonths(sub.startedAt, index);
    if (chargeAt === null || chargeAt > until) break;
    if (sub.cancelledAt !== undefined && chargeAt >= sub.cancelledAt) break;
    if (chargeAt > after) charges.push({ subscriptionId: sub.id, name: sub.name, amountCents: sub.amountCents, chargeAt, index });
  }
  return charges;
}

export function lateFeesAt(tasks: readonly TaskView[], targetAsOf: number): ProjectedLateFee[] {
  return tasks
    .filter((t) => t.status === 'active' && t.bill !== undefined && t.dueAt !== undefined && targetAsOf > t.dueAt)
    .map((t) => ({
      taskId: t.id,
      title: t.title,
      billCents: t.bill!.amountCents,
      dueAt: t.dueAt!,
      feeCents: PRICE_IN_TIME_POLICY.lateFeeCents,
      feeWorkHours: workHours(PRICE_IN_TIME_POLICY.lateFeeCents),
    }));
}

/**
 * Pure future projection: `project(log, { fromAsOf, toAsOf })` with `toAsOf >= fromAsOf`.
 * Uses only events with `occurredAt <= fromAsOf`; nothing is appended.
 */
export function project(log: readonly DomainEvent[], range: { fromAsOf: number; toAsOf: number }): Projection {
  const { fromAsOf, toAsOf } = range;
  assertTimeMs(fromAsOf, 'fromAsOf');
  assertTimeMs(toAsOf, 'toAsOf');
  if (toAsOf < fromAsOf) throw new RangeError('toAsOf must not be before fromAsOf.');
  const known = log.filter((event) => event.occurredAt <= fromAsOf);
  const from = stateAt(known, fromAsOf);
  const at = stateAt(known, toAsOf);
  const charges = from.budget.subscriptions
    .flatMap((sub) => chargesBetween(sub, fromAsOf, toAsOf))
    .sort((a, b) => a.chargeAt - b.chargeAt || (a.subscriptionId < b.subscriptionId ? -1 : 1));
  const lateFees = lateFeesAt(at.tasks, toAsOf);
  const projectedOutflowCents =
    charges.reduce((sum, c) => sum + c.amountCents, 0) + lateFees.reduce((sum, f) => sum + f.feeCents, 0);
  return { from, at, hypothetical: true, charges, lateFees, projectedOutflowCents };
}

/**
 * Commitment coverage (runway proposal approved 2026-12-02): how many months of current
 * subscription commitments the recorded balance covers. `null` when there are no commitments or
 * the balance is not positive. Variable spending is not estimated; the UI says so.
 */
export function commitmentCoverageMonths(state: WorldState): number | null {
  const { recordedBalanceCents, activeMonthlyCents } = state.budget;
  if (activeMonthlyCents <= 0 || recordedBalanceCents <= 0) return null;
  return recordedBalanceCents / activeMonthlyCents;
}

/**
 * Monthly budget (approved 2026-12-02). The period is the UTC calendar month containing
 * `state.asOf`. The limit is compared against two separate sub-totals: recorded expenses in the
 * period so far (voided entries excluded) and active monthly subscription commitments. Neither
 * sub-total is ever recorded as the other.
 */
export interface MonthlyBudgetView {
  readonly limitCents: number | undefined;
  readonly periodStart: number;
  /** Exclusive end: the start of the next UTC month. */
  readonly periodEnd: number;
  readonly recordedExpenseCents: number;
  readonly activeSubscriptionCents: number;
  /** `recordedExpenseCents + activeSubscriptionCents`. */
  readonly committedCents: number;
  /** `limitCents - committedCents` (negative when over), or undefined without a limit. */
  readonly remainingCents: number | undefined;
  readonly over: boolean;
}

export function monthlyBudget(state: WorldState): MonthlyBudgetView {
  const date = new Date(state.asOf);
  const periodStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const periodEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const recordedExpenseCents = state.budget.entries
    .filter((e) => e.kind === 'expense' && !e.voided && e.occurredAt >= periodStart && e.occurredAt <= state.asOf)
    .reduce((sum, e) => sum + e.amountCents, 0);
  const activeSubscriptionCents = state.budget.activeMonthlyCents;
  const committedCents = recordedExpenseCents + activeSubscriptionCents;
  const limitCents = state.budget.monthlyLimitCents;
  const remainingCents = limitCents === undefined ? undefined : limitCents - committedCents;
  return {
    limitCents,
    periodStart,
    periodEnd,
    recordedExpenseCents,
    activeSubscriptionCents,
    committedCents,
    remainingCents,
    over: remainingCents !== undefined && remainingCents < 0,
  };
}

/** "What if I cancel?": a hypothetical comparison. Nothing is appended and no event is created. */
export interface CancellationPreview {
  readonly hypothetical: true;
  readonly subscriptionId: string;
  readonly name: string;
  /** Charges of this subscription in `(fromAsOf, toAsOf]` that a cancellation now would avoid. */
  readonly avoidedCharges: readonly ProjectedCharge[];
  readonly avoidedCents: number;
  readonly avoidedWorkHours: number;
  readonly monthlyBeforeCents: number;
  readonly monthlyAfterCents: number;
  readonly coverageBeforeMonths: number | null;
  readonly coverageAfterMonths: number | null;
}

/** Returns undefined unless the subscription is active at `fromAsOf`. Pure. */
export function previewCancellation(
  log: readonly DomainEvent[],
  subscriptionId: string,
  range: { fromAsOf: number; toAsOf: number },
): CancellationPreview | undefined {
  const projection = project(log, range);
  const sub = projection.from.budget.subscriptions.find((s) => s.id === subscriptionId);
  if (!sub || sub.status !== 'active') return undefined;
  const avoidedCharges = projection.charges.filter((c) => c.subscriptionId === subscriptionId);
  const avoidedCents = avoidedCharges.reduce((total, c) => total + c.amountCents, 0);
  const before = projection.from;
  const monthlyAfterCents = before.budget.activeMonthlyCents - sub.amountCents;
  const after = { ...before, budget: { ...before.budget, activeMonthlyCents: monthlyAfterCents } };
  return {
    hypothetical: true,
    subscriptionId,
    name: sub.name,
    avoidedCharges,
    avoidedCents,
    avoidedWorkHours: workHours(avoidedCents),
    monthlyBeforeCents: before.budget.activeMonthlyCents,
    monthlyAfterCents,
    coverageBeforeMonths: commitmentCoverageMonths(before),
    coverageAfterMonths: commitmentCoverageMonths(after),
  };
}

/** One changed value in an Engine Lens explanation. */
export interface FieldChange {
  readonly field: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface EventExplanation {
  readonly event: DomainEvent;
  readonly entityKind: 'task' | 'ledger' | 'subscription' | 'focus';
  readonly entityId: string;
  /** Name of the entity after the event (or before it, if it no longer has one). */
  readonly entityName: string | undefined;
  readonly policy: { readonly id: string; readonly version: number } | undefined;
  /** Derived values that differ between the replay just before and just after this event. */
  readonly changes: readonly FieldChange[];
}

const ENTITY_KIND: Record<DomainEvent['type'], EventExplanation['entityKind']> = {
  TaskCreated: 'task',
  TaskPriorityChanged: 'task',
  TaskCompleted: 'task',
  TaskReleased: 'task',
  TaskPostponed: 'task',
  TaskRescheduled: 'task',
  TaskPostponementRestored: 'task',
  TaskProtected: 'task',
  IncomeAdded: 'ledger',
  ExpenseAdded: 'ledger',
  SubscriptionAdded: 'subscription',
  SubscriptionCancelled: 'subscription',
  FocusSessionStarted: 'focus',
  FocusSessionPaused: 'focus',
  FocusSessionResumed: 'focus',
  FocusSessionEnded: 'focus',
  TaskRenamed: 'task',
  LedgerEntryVoided: 'ledger',
  MonthlyBudgetLimitSet: 'ledger',
};

const POLICY_FOR: Partial<Record<DomainEvent['type'], { id: string; version: number }>> = {
  TaskPostponed: { id: 'postpone-default', version: 1 },
  SubscriptionAdded: { id: 'subscription-leak', version: 1 },
  SubscriptionCancelled: { id: 'subscription-leak', version: 1 },
};

function diff(before: Record<string, unknown> | undefined, after: Record<string, unknown> | undefined, fields: readonly string[]): FieldChange[] {
  return fields
    .map((field) => ({ field, before: before?.[field], after: after?.[field] }))
    .filter((c) => JSON.stringify(c.before) !== JSON.stringify(c.after));
}

const TASK_FIELDS = ['title', 'status', 'importance', 'dueAt', 'overdue', 'postponementCount', 'protected'] as const;
const SUB_FIELDS = ['status', 'amountCents', 'costSignal', 'reviewAgeSignal', 'isLeak'] as const;
const BUDGET_FIELDS = ['incomeCents', 'expenseCents', 'recordedBalanceCents', 'activeMonthlyCents', 'monthlyLimitCents'] as const;

/**
 * Engine Lens cause chain: replays the log prefix just before and just after `eventId`, both
 * evaluated at the event's own time, and reports what actually changed. Returns undefined if the
 * event is not in the log. Pure; invents nothing.
 */
export function explainEvent(log: readonly DomainEvent[], eventId: string): EventExplanation | undefined {
  const sorted = sortEvents(log);
  const index = sorted.findIndex((e) => e.id === eventId);
  const event = sorted[index];
  if (!event) return undefined;
  const before = stateAt(sorted.slice(0, index), event.occurredAt);
  const after = stateAt(sorted.slice(0, index + 1), event.occurredAt);
  const kind = ENTITY_KIND[event.type];
  let changes: FieldChange[] = [];
  let entityName: string | undefined;
  if (kind === 'task') {
    const b = before.tasks.find((t) => t.id === event.entityId);
    const a = after.tasks.find((t) => t.id === event.entityId);
    entityName = a?.title ?? b?.title;
    changes = diff(b as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>, TASK_FIELDS);
  } else if (kind === 'subscription') {
    const b = before.budget.subscriptions.find((s) => s.id === event.entityId);
    const a = after.budget.subscriptions.find((s) => s.id === event.entityId);
    entityName = a?.name ?? b?.name;
    changes = [
      ...diff(b as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>, SUB_FIELDS),
      ...diff(before.budget as unknown as Record<string, unknown>, after.budget as unknown as Record<string, unknown>, ['activeMonthlyCents']),
    ];
  } else if (kind === 'ledger') {
    entityName =
      event.type === 'MonthlyBudgetLimitSet' ? 'Monthly budget' : after.budget.entries.find((e) => e.id === event.entityId)?.label;
    changes = diff(before.budget as unknown as Record<string, unknown>, after.budget as unknown as Record<string, unknown>, BUDGET_FIELDS);
  } else {
    const b = before.focus.sessions.find((s) => s.id === event.entityId);
    const a = after.focus.sessions.find((s) => s.id === event.entityId);
    changes = diff(b as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>, ['status', 'focusedMs']);
  }
  return { event, entityKind: kind, entityId: event.entityId, entityName, policy: POLICY_FOR[event.type], changes };
}
