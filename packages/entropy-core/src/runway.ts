/**
 * Runway estimate (owner decision 2026-12-04, DEC-38; refines DEC-14). Conservative: a figure is
 * produced only when every prerequisite below holds; otherwise the app keeps saying "Runway not yet
 * estimable". Pure: reads a `WorldState`, writes nothing, never reads a clock.
 *
 *   monthly burn = (non-voided expenses of the 3 complete calendar months before `asOf`'s month) / 3
 *                  + monthly amounts of the subscriptions active at `asOf`
 *   runway       = available funds / monthly burn            (in months)
 *
 * Available funds are the app's existing, approved "recorded balance" (DEC-14): recorded income
 * minus recorded expenses, voided entries excluded. It is a ledger balance, not verified cash: there
 * is no opening balance, and subscription charges are never deducted from it (D-03). No other
 * figure (income totals, budget limits) is ever used as cash.
 *
 * Prerequisites, all required:
 *  1. History: the ledger's first entry is at or before the first instant of the earliest of the
 *     3 months, so no part of the window is unrecorded.
 *  2. Each of the 3 months holds at least one expense that is not voided at `asOf`.
 *  3. Available funds are a finite number above zero.
 *  4. The monthly burn is a finite number above zero.
 * The current (incomplete) month is never part of the average; projected charges never are either.
 */
import type { WorldState } from './state';

export const RUNWAY_POLICY = Object.freeze({
  id: 'runway-conservative',
  version: 1,
  /** Complete calendar months of recorded expenses required, and averaged. */
  completeMonths: 3,
} as const);

export type RunwayUnavailableReason =
  /** Fewer than 3 complete months of recorded history, or a month in the window without an expense. */
  | 'history-too-short'
  /** The recorded balance is zero, negative or not a finite number. */
  | 'funds-not-positive'
  /** The monthly burn is zero or not a finite number, so a division would mean nothing. */
  | 'no-spending';

export interface RunwayEstimate {
  readonly estimable: true;
  /** Exact runway in months (available funds / monthly burn). */
  readonly months: number;
  /** `months` rounded to one decimal place, for display. */
  readonly monthsRounded: number;
  /** The recorded balance used as available funds. */
  readonly fundsCents: number;
  /** Average monthly recorded expenses of the 3 complete months. May carry a fraction of a cent. */
  readonly averageMonthlyExpenseCents: number;
  /** Monthly amounts of the subscriptions active at `asOf`. */
  readonly activeSubscriptionCents: number;
  /** `averageMonthlyExpenseCents + activeSubscriptionCents`. */
  readonly monthlyBurnCents: number;
  /** First instant of the earliest of the 3 months. */
  readonly windowStart: number;
  /** Exclusive end: the first instant of `asOf`'s month. */
  readonly windowEnd: number;
}

export interface RunwayUnavailable {
  readonly estimable: false;
  readonly reason: RunwayUnavailableReason;
}

export type RunwayView = RunwayEstimate | RunwayUnavailable;

/** First instant of the UTC calendar month `offset` months from the one containing `ms`. */
function monthStart(ms: number, offset: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1);
}

const unavailable = (reason: RunwayUnavailableReason): RunwayUnavailable => ({ estimable: false, reason });

export function runwayEstimate(state: WorldState): RunwayView {
  const windowStart = monthStart(state.asOf, -RUNWAY_POLICY.completeMonths);
  const windowEnd = monthStart(state.asOf, 0);
  if (!Number.isFinite(windowStart) || !Number.isFinite(windowEnd)) return unavailable('history-too-short');

  const entries = state.budget.entries;
  // 1. The ledger must have started by the first instant of the window (voided entries still count
  // as the ledger having existed).
  const earliest = entries.reduce((min, e) => Math.min(min, e.occurredAt), Number.POSITIVE_INFINITY);
  if (!(earliest <= windowStart)) return unavailable('history-too-short');

  // 2. Every month of the window has a non-voided expense.
  const expenses = entries.filter((e) => e.kind === 'expense' && !e.voided && e.occurredAt >= windowStart && e.occurredAt < windowEnd);
  for (let k = 0; k < RUNWAY_POLICY.completeMonths; k += 1) {
    const from = monthStart(windowStart, k);
    const to = monthStart(windowStart, k + 1);
    if (!expenses.some((e) => e.occurredAt >= from && e.occurredAt < to)) return unavailable('history-too-short');
  }

  // 3. Available funds: the recorded balance, strictly positive.
  const fundsCents = state.budget.recordedBalanceCents;
  if (!Number.isFinite(fundsCents) || fundsCents <= 0) return unavailable('funds-not-positive');

  // 4. Monthly burn.
  const averageMonthlyExpenseCents = expenses.reduce((sum, e) => sum + e.amountCents, 0) / RUNWAY_POLICY.completeMonths;
  const activeSubscriptionCents = state.budget.activeMonthlyCents;
  const monthlyBurnCents = averageMonthlyExpenseCents + activeSubscriptionCents;
  if (!Number.isFinite(monthlyBurnCents) || monthlyBurnCents <= 0) return unavailable('no-spending');

  const months = fundsCents / monthlyBurnCents;
  return {
    estimable: true,
    months,
    monthsRounded: Math.round(months * 10) / 10,
    fundsCents,
    averageMonthlyExpenseCents,
    activeSubscriptionCents,
    monthlyBurnCents,
    windowStart,
    windowEnd,
  };
}
