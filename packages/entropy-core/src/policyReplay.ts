/**
 * Policy replay (enhancement pack F2, owner-approved Q3): "what if the rules were different?".
 *
 * Recomputes only the policy-dependent derived values of the recorded history under a scenario
 * `PolicySet`. Scenario policies are inputs, never events. The engine's own policies, `stateAt` and
 * the log are untouched. Values recorded in events (for example a postponed due date) cannot change
 * under replay, so they are not part of the result. Pure: no clock, no store, no mutation.
 *
 * | Field                            | Derived values it drives                                    |
 * |----------------------------------|-------------------------------------------------------------|
 * | leak.maxMonthlyCostCents         | cost condition, leak classification, leak count             |
 * | leak.reviewAfterCalendarMonths   | review-due time, review-age condition, leak classification  |
 * | priceInTime.hourlyValueCents     | work-hours of subscriptions, bills and late fees            |
 * | priceInTime.lateFeeCents         | projected late fee per overdue bill, total late fees        |
 */
import type { DomainEvent } from '@entropy/contracts';
import { addUtcCalendarMonths, SUBSCRIPTION_LEAK_POLICY } from './policy';
import { PRICE_IN_TIME_POLICY } from './projection';
import { stateAt } from './state';

export interface PolicySet {
  readonly leak: { readonly maxMonthlyCostCents: number; readonly reviewAfterCalendarMonths: number };
  readonly priceInTime: { readonly hourlyValueCents: number; readonly lateFeeCents: number };
}

/** The recorded policies, exactly. Replay under this set reproduces the recorded derived values. */
export const DEFAULT_POLICY_SET: PolicySet = Object.freeze({
  leak: Object.freeze({
    maxMonthlyCostCents: SUBSCRIPTION_LEAK_POLICY.maxMonthlyCostCents,
    reviewAfterCalendarMonths: SUBSCRIPTION_LEAK_POLICY.reviewAfterCalendarMonths,
  }),
  priceInTime: Object.freeze({
    hourlyValueCents: PRICE_IN_TIME_POLICY.hourlyValueCents,
    lateFeeCents: PRICE_IN_TIME_POLICY.lateFeeCents,
  }),
});

/** Allowed ranges for each replayable field (inclusive, integers). */
export const POLICY_FIELD_LIMITS = Object.freeze({
  maxMonthlyCostCents: { min: 1, max: 10_000_000 },
  reviewAfterCalendarMonths: { min: 1, max: 24 },
  hourlyValueCents: { min: 100, max: 1_000_000 },
  lateFeeCents: { min: 0, max: 1_000_000 },
} as const);

/** Returns one message per invalid field; empty when the set is valid. */
export function validatePolicySet(policy: PolicySet): string[] {
  const fields: [keyof typeof POLICY_FIELD_LIMITS, number][] = [
    ['maxMonthlyCostCents', policy.leak.maxMonthlyCostCents],
    ['reviewAfterCalendarMonths', policy.leak.reviewAfterCalendarMonths],
    ['hourlyValueCents', policy.priceInTime.hourlyValueCents],
    ['lateFeeCents', policy.priceInTime.lateFeeCents],
  ];
  return fields
    .filter(([name, value]) => {
      const { min, max } = POLICY_FIELD_LIMITS[name];
      return !Number.isSafeInteger(value) || value < min || value > max;
    })
    .map(([name]) => {
      const { min, max } = POLICY_FIELD_LIMITS[name];
      return `${name} must be a whole number from ${min} to ${max}.`;
    });
}

export interface ReplayedSubscription {
  readonly id: string;
  readonly name: string;
  readonly amountCents: number;
  readonly active: boolean;
  readonly reviewDueAt: number | null;
  readonly costSignal: boolean;
  readonly reviewAgeSignal: boolean;
  readonly isLeak: boolean;
  readonly monthlyWorkHours: number;
  /** Events that recorded this subscription (added, cancelled). */
  readonly causeEventIds: readonly string[];
}

export interface ReplayedBill {
  readonly taskId: string;
  readonly title: string;
  readonly billCents: number;
  readonly billWorkHours: number;
  /** Projected late fee at `asOf` (task active, billed and past due), else 0. */
  readonly lateFeeCents: number;
  readonly causeEventIds: readonly string[];
}

export interface PolicyReplay {
  readonly asOf: number;
  readonly policy: PolicySet;
  readonly hypothetical: boolean;
  readonly subscriptions: readonly ReplayedSubscription[];
  readonly bills: readonly ReplayedBill[];
  readonly leakCount: number;
  readonly monthlyCommitmentWorkHours: number;
  readonly totalLateFeeCents: number;
}

/** Derived values of the recorded history at `asOf`, evaluated under `policy`. */
export function replayUnderPolicy(log: readonly DomainEvent[], asOf: number, policy: PolicySet = DEFAULT_POLICY_SET): PolicyReplay {
  const errors = validatePolicySet(policy);
  if (errors.length > 0) throw new RangeError(errors.join(' '));
  const state = stateAt(log, asOf);
  const hours = (cents: number) => cents / policy.priceInTime.hourlyValueCents;
  const causes = (entityId: string) => log.filter((e) => e.entityId === entityId && e.occurredAt <= asOf).map((e) => e.id);

  const subscriptions = state.budget.subscriptions.map((sub): ReplayedSubscription => {
    const dueAt = addUtcCalendarMonths(sub.startedAt, policy.leak.reviewAfterCalendarMonths);
    const costSignal = sub.amountCents <= policy.leak.maxMonthlyCostCents;
    const reviewAgeSignal = dueAt !== null && asOf >= dueAt;
    const active = sub.status === 'active';
    return {
      id: sub.id,
      name: sub.name,
      amountCents: sub.amountCents,
      active,
      reviewDueAt: dueAt,
      costSignal,
      reviewAgeSignal,
      isLeak: active && costSignal && reviewAgeSignal,
      monthlyWorkHours: hours(sub.amountCents),
      causeEventIds: causes(sub.id),
    };
  });
  const bills = state.tasks
    .filter((t) => t.bill !== undefined)
    .map((t): ReplayedBill => {
      const pastDue = t.status === 'active' && t.dueAt !== undefined && asOf > t.dueAt;
      return {
        taskId: t.id,
        title: t.title,
        billCents: t.bill!.amountCents,
        billWorkHours: hours(t.bill!.amountCents),
        lateFeeCents: pastDue ? policy.priceInTime.lateFeeCents : 0,
        causeEventIds: causes(t.id),
      };
    });
  return {
    asOf,
    policy,
    hypothetical: !samePolicy(policy, DEFAULT_POLICY_SET),
    subscriptions,
    bills,
    leakCount: subscriptions.filter((s) => s.isLeak).length,
    monthlyCommitmentWorkHours: hours(state.budget.activeMonthlyCents),
    totalLateFeeCents: bills.reduce((sum, b) => sum + b.lateFeeCents, 0),
  };
}

export type ReplayValue = number | boolean | null;

/** One derived value that differs between two replays, with the recorded events behind it. */
export interface ReplayDiff {
  readonly metricId: string;
  /** Kind of value, for display: 'leak', 'cost', 'review', 'hours', 'fee', 'count'. */
  readonly kind: 'leak' | 'cost' | 'review' | 'reviewDue' | 'hours' | 'fee' | 'count';
  /** Name of the subscription or bill, or undefined for a total. */
  readonly subject: string | undefined;
  readonly before: ReplayValue;
  readonly after: ReplayValue;
  readonly causeEventIds: readonly string[];
}

/** Hours compared to 0.01, so floating-point noise is never reported as a change. */
const differs = (a: ReplayValue, b: ReplayValue) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) > 0.005 : a !== b;

/** What changes from `base` to `scenario`. Both must replay the same log at the same time. */
export function diffReplays(base: PolicyReplay, scenario: PolicyReplay): ReplayDiff[] {
  if (base.asOf !== scenario.asOf) throw new RangeError('Both replays must be at the same asOf.');
  const out: ReplayDiff[] = [];
  const push = (d: ReplayDiff) => {
    if (differs(d.before, d.after)) out.push(d);
  };
  for (const after of scenario.subscriptions) {
    const before = base.subscriptions.find((s) => s.id === after.id);
    if (!before) continue;
    const common = { subject: after.name, causeEventIds: after.causeEventIds };
    push({ ...common, metricId: `sub:${after.id}:leak`, kind: 'leak', before: before.isLeak, after: after.isLeak });
    push({ ...common, metricId: `sub:${after.id}:cost`, kind: 'cost', before: before.costSignal, after: after.costSignal });
    push({ ...common, metricId: `sub:${after.id}:review`, kind: 'review', before: before.reviewAgeSignal, after: after.reviewAgeSignal });
    push({ ...common, metricId: `sub:${after.id}:reviewDue`, kind: 'reviewDue', before: before.reviewDueAt, after: after.reviewDueAt });
    push({ ...common, metricId: `sub:${after.id}:hours`, kind: 'hours', before: before.monthlyWorkHours, after: after.monthlyWorkHours });
  }
  for (const after of scenario.bills) {
    const before = base.bills.find((b) => b.taskId === after.taskId);
    if (!before) continue;
    const common = { subject: after.title, causeEventIds: after.causeEventIds };
    push({ ...common, metricId: `bill:${after.taskId}:fee`, kind: 'fee', before: before.lateFeeCents, after: after.lateFeeCents });
    push({ ...common, metricId: `bill:${after.taskId}:hours`, kind: 'hours', before: before.billWorkHours, after: after.billWorkHours });
  }
  const changedCauses = (ids: (d: ReplayDiff) => boolean) => [...new Set(out.filter(ids).flatMap((d) => d.causeEventIds))];
  push({ metricId: 'total:leaks', kind: 'count', subject: undefined, before: base.leakCount, after: scenario.leakCount, causeEventIds: changedCauses((d) => d.kind === 'leak') });
  push({ metricId: 'total:lateFees', kind: 'fee', subject: undefined, before: base.totalLateFeeCents, after: scenario.totalLateFeeCents, causeEventIds: changedCauses((d) => d.kind === 'fee') });
  push({
    metricId: 'total:monthlyHours',
    kind: 'hours',
    subject: undefined,
    before: base.monthlyCommitmentWorkHours,
    after: scenario.monthlyCommitmentWorkHours,
    causeEventIds: [...new Set(scenario.subscriptions.filter((s) => s.active).flatMap((s) => s.causeEventIds))],
  });
  return out;
}

export function samePolicy(a: PolicySet, b: PolicySet): boolean {
  return (
    a.leak.maxMonthlyCostCents === b.leak.maxMonthlyCostCents &&
    a.leak.reviewAfterCalendarMonths === b.leak.reviewAfterCalendarMonths &&
    a.priceInTime.hourlyValueCents === b.priceInTime.hourlyValueCents &&
    a.priceInTime.lateFeeCents === b.priceInTime.lateFeeCents
  );
}
