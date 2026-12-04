import { MAX_TIME_MS, TimeSchema } from '@entropy/contracts';

/**
 * Subscription leak policy (D-02, owner-approved 2026-12-01). Plain versioned data, not a framework.
 *
 * - Cost signal: monthly amount at or below `maxMonthlyCostCents` (inclusive).
 * - Review-age signal: `asOf` is at or after one UTC calendar month after the original `SubscriptionAdded`
 *   time ("age since added", an MVP proxy; there is no review event). The interval is 28 to 31 days,
 *   so it is a calendar rule, not a fixed day count.
 * - Leak: an active subscription meeting both signals. Classification never cancels anything.
 */
export const SUBSCRIPTION_LEAK_POLICY = Object.freeze({
  id: 'subscription-leak',
  version: 1,
  maxMonthlyCostCents: 100_000,
  reviewAfterCalendarMonths: 1,
} as const);

/**
 * Postponement policy (approved 2026-12-02). Postpone applies only to an active task with a due date.
 * If the due date is still after the command time, it moves forward by `defaultDelayMs`; if the task
 * is due now or overdue, the new due date is the command time plus `defaultDelayMs`.
 */
export const POSTPONE_POLICY = Object.freeze({
  id: 'postpone-default',
  version: 1,
  defaultDelayMs: 24 * 60 * 60 * 1000,
} as const);

/** The due date a default postponement produces, or `null` if it would exceed `MAX_TIME_MS`. */
export function postponedDueAt(dueAt: number, issuedAt: number): number | null {
  const base = dueAt > issuedAt ? dueAt : issuedAt;
  const next = base + POSTPONE_POLICY.defaultDelayMs;
  return TimeSchema.safeParse(next).success ? next : null;
}

/** Throws a `RangeError` unless `ms` satisfies the contract's `TimeSchema` (integer, 0 to `MAX_TIME_MS`). */
export function assertTimeMs(ms: number, name = 'time'): void {
  if (!TimeSchema.safeParse(ms).success) {
    throw new RangeError(`${name} must be an integer epoch millisecond from 0 to ${MAX_TIME_MS}; got ${ms}.`);
  }
}

/**
 * Adds whole UTC calendar months to `ms`, keeping the UTC time of day and clamping the day to the
 * last day of the target month (for example 31 January plus one month is 28 or 29 February).
 * Deterministic: it reads no clock.
 *
 * Throws a `RangeError` for an invalid `ms` or a `months` value that is not a non-negative integer.
 * Returns `null` when the result would be later than `MAX_TIME_MS`, which no `Date` can represent.
 */
export function addUtcCalendarMonths(ms: number, months: number): number | null {
  assertTimeMs(ms);
  if (!Number.isSafeInteger(months) || months < 0) {
    throw new RangeError(`months must be a non-negative integer; got ${months}.`);
  }
  const start = new Date(ms);
  const monthIndex = start.getUTCMonth() + months;
  const year = start.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDay = daysInUtcMonth(year, month);
  const result = Date.UTC(
    year,
    month,
    Math.min(start.getUTCDate(), lastDay),
    start.getUTCHours(),
    start.getUTCMinutes(),
    start.getUTCSeconds(),
    start.getUTCMilliseconds(),
  );
  return TimeSchema.safeParse(result).success ? result : null;
}

/**
 * Days in a proleptic Gregorian month (0-based `month`), by arithmetic only, so it also works for
 * months whose end lies beyond the `Date` range.
 */
function daysInUtcMonth(year: number, month: number): number {
  if (month === 1) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [3, 5, 8, 10].includes(month) ? 30 : 31;
}

/**
 * The instant at which the review-age signal becomes due for a subscription added at `addedAt`,
 * or `null` if that instant is beyond `MAX_TIME_MS` (the signal can then never be due).
 */
export function reviewDueAt(addedAt: number): number | null {
  return addUtcCalendarMonths(addedAt, SUBSCRIPTION_LEAK_POLICY.reviewAfterCalendarMonths);
}
