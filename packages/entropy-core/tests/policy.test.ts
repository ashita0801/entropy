import { MAX_TIME_MS, type DomainEvent } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import {
  addUtcCalendarMonths,
  assertTimeMs,
  createEngine,
  createInMemoryEventStore,
  reviewDueAt,
  stateAt,
  SUBSCRIPTION_LEAK_POLICY,
} from '../src/index';

const sub = (seq: number, occurredAt: number, amountCents: number): DomainEvent => ({
  id: `e${seq}`, seq, occurredAt, entityId: `s${seq}`, type: 'SubscriptionAdded', schemaVersion: 1, commandId: `c${seq}`,
  payload: { name: `Sub ${seq}`, amountCents, cadence: 'monthly' },
});

describe('subscription leak policy v1 (D-02)', () => {
  it('holds the owner-approved values as versioned data, with no fixed day count', () => {
    expect(SUBSCRIPTION_LEAK_POLICY).toEqual({ id: 'subscription-leak', version: 1, maxMonthlyCostCents: 100_000, reviewAfterCalendarMonths: 1 });
    expect(Object.isFrozen(SUBSCRIPTION_LEAK_POLICY)).toBe(true);
  });

  it.each([
    ['mid-month, time of day kept', Date.UTC(2026, 10, 27, 12, 0, 0), Date.UTC(2026, 11, 27, 12, 0, 0)],
    ['year rollover', Date.UTC(2026, 11, 15, 8, 30, 15, 250), Date.UTC(2027, 0, 15, 8, 30, 15, 250)],
    ['31 Jan to 28 Feb (non-leap)', Date.UTC(2026, 0, 31, 23, 59, 59, 999), Date.UTC(2026, 1, 28, 23, 59, 59, 999)],
    ['31 Jan to 29 Feb (leap)', Date.UTC(2028, 0, 31, 6), Date.UTC(2028, 1, 29, 6)],
    ['29 Feb (leap) to 29 Mar', Date.UTC(2028, 1, 29), Date.UTC(2028, 2, 29)],
    ['28 Feb to 28 Mar', Date.UTC(2026, 1, 28), Date.UTC(2026, 2, 28)],
    ['31 Mar to 30 Apr', Date.UTC(2026, 2, 31), Date.UTC(2026, 3, 30)],
    ['30 Apr to 30 May', Date.UTC(2026, 3, 30), Date.UTC(2026, 4, 30)],
    ['31 Jan 2100 to 28 Feb (century, not leap)', Date.UTC(2100, 0, 31), Date.UTC(2100, 1, 28)],
    ['31 Jan 2000 to 29 Feb (400-year leap)', Date.UTC(2000, 0, 31), Date.UTC(2000, 1, 29)],
    ['31 Aug to 30 Sep', Date.UTC(2026, 7, 31), Date.UTC(2026, 8, 30)],
  ])('adds one UTC calendar month: %s', (_name, from, to) => {
    expect(addUtcCalendarMonths(from, 1)).toBe(to);
    expect(reviewDueAt(from)).toBe(to);
  });

  it('gives intervals of 28, 29, 30 and 31 days depending on the month', () => {
    const days = (from: number) => (reviewDueAt(from)! - from) / 86_400_000;
    expect([days(Date.UTC(2026, 1, 1)), days(Date.UTC(2028, 1, 1)), days(Date.UTC(2026, 3, 1)), days(Date.UTC(2026, 0, 1))]).toEqual([28, 29, 30, 31]);
  });

  it('sets the review-age signal just before, exactly at and just after the due instant', () => {
    const added = Date.UTC(2026, 0, 31, 9);
    const due = Date.UTC(2026, 1, 28, 9);
    const signal = (asOf: number) => stateAt([sub(0, added, 500)], asOf).budget.subscriptions[0]!;
    expect(signal(due - 1)).toMatchObject({ reviewDueAt: due, reviewAgeSignal: false, isLeak: false });
    expect(signal(due)).toMatchObject({ reviewAgeSignal: true, isLeak: true });
    expect(signal(due + 1)).toMatchObject({ reviewAgeSignal: true, isLeak: true });
  });

  it('uses an inclusive 100000-cent cost boundary, independent of age', () => {
    const asOf = Date.UTC(2026, 5, 1);
    const subs = stateAt([sub(0, 0, 100_000), sub(1, 0, 100_001), sub(2, asOf, 100)], asOf).budget.subscriptions;
    expect(subs.map(({ amountCents, costSignal, reviewAgeSignal, isLeak }) => ({ amountCents, costSignal, reviewAgeSignal, isLeak }))).toEqual([
      { amountCents: 100_000, costSignal: true, reviewAgeSignal: true, isLeak: true },
      { amountCents: 100_001, costSignal: false, reviewAgeSignal: true, isLeak: false },
      { amountCents: 100, costSignal: true, reviewAgeSignal: false, isLeak: false },
    ]);
  });

  it('is deterministic: two independently built stores give the same, independently specified state', () => {
    const added = Date.UTC(2026, 0, 31, 10);
    const cancelAt = Date.UTC(2026, 1, 10, 10);
    const commands = [
      { type: 'AddSubscription', commandId: 'c1', issuedAt: added, subscriptionId: 'news', name: 'News', amountCents: 900, cadence: 'monthly' },
      { type: 'AddSubscription', commandId: 'c2', issuedAt: added, subscriptionId: 'gym', name: 'Gym', amountCents: 150_000, cadence: 'monthly' },
      { type: 'AddSubscription', commandId: 'c3', issuedAt: added, subscriptionId: 'film', name: 'Film', amountCents: 1_500, cadence: 'monthly' },
      { type: 'CancelSubscription', commandId: 'c4', issuedAt: cancelAt, subscriptionId: 'film' },
    ];
    const build = () => {
      const engine = createEngine(createInMemoryEventStore());
      for (const command of commands) expect(engine.submit(command).status).toBe('accepted');
      return engine;
    };
    const a = build();
    const b = build();
    const logA = a.history();
    const textA = JSON.stringify(logA);
    const asOf = Date.UTC(2026, 2, 1, 10);

    expect(a.stateAt(asOf)).toEqual(b.stateAt(asOf));
    expect(a.stateAt(asOf).budget.subscriptions).toEqual([
      { id: 'news', name: 'News', amountCents: 900, cadence: 'monthly', status: 'active', startedAt: added, cancelledAt: undefined, ageSinceAddedMs: 29 * 86_400_000, reviewDueAt: Date.UTC(2026, 1, 28, 10), costSignal: true, reviewAgeSignal: true, isLeak: true },
      { id: 'gym', name: 'Gym', amountCents: 150_000, cadence: 'monthly', status: 'active', startedAt: added, cancelledAt: undefined, ageSinceAddedMs: 29 * 86_400_000, reviewDueAt: Date.UTC(2026, 1, 28, 10), costSignal: false, reviewAgeSignal: true, isLeak: false },
      { id: 'film', name: 'Film', amountCents: 1_500, cadence: 'monthly', status: 'cancelled', startedAt: added, cancelledAt: cancelAt, ageSinceAddedMs: 29 * 86_400_000, reviewDueAt: Date.UTC(2026, 1, 28, 10), costSignal: true, reviewAgeSignal: true, isLeak: false },
    ]);
    expect(a.history()).toBe(logA);
    expect(JSON.stringify(a.history())).toBe(textA);
  });
});

describe('timestamp range (0 to MAX_TIME_MS)', () => {
  const maxDue = Date.UTC(275760, 8, 13); // the last representable Date: 275760-09-13T00:00:00.000Z

  it('accepts 0, a normal time and the maximum', () => {
    expect(maxDue).toBe(MAX_TIME_MS);
    expect(addUtcCalendarMonths(0, 1)).toBe(Date.UTC(1970, 1, 1));
    expect(addUtcCalendarMonths(Date.UTC(2026, 11, 1, 12), 1)).toBe(Date.UTC(2027, 0, 1, 12));
    expect(addUtcCalendarMonths(MAX_TIME_MS, 0)).toBe(MAX_TIME_MS);
    expect(() => stateAt([], MAX_TIME_MS)).not.toThrow();
  });

  it.each([
    ['one above the maximum', MAX_TIME_MS + 1],
    ['a fraction', 1.5],
    ['a negative value', -1],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['NaN', Number.NaN],
  ])('rejects %s explicitly instead of producing an Invalid Date', (_name, value) => {
    expect(() => addUtcCalendarMonths(value, 1)).toThrow(RangeError);
    expect(() => reviewDueAt(value)).toThrow(RangeError);
    expect(() => stateAt([], value)).toThrow(RangeError);
    expect(() => assertTimeMs(value)).toThrow(RangeError);
  });

  it('rejects a months value that is not a non-negative integer', () => {
    for (const months of [-1, 0.5, Number.NaN]) expect(() => addUtcCalendarMonths(0, months)).toThrow(RangeError);
  });

  it('returns the maximum when the due instant is exactly representable, and null beyond it', () => {
    expect(reviewDueAt(Date.UTC(275760, 7, 13))).toBe(MAX_TIME_MS);
    expect(reviewDueAt(Date.UTC(275760, 7, 13, 0, 0, 0, 1))).toBeNull();
    expect(reviewDueAt(Date.UTC(275760, 7, 31))).toBeNull();
    expect(addUtcCalendarMonths(MAX_TIME_MS, 1)).toBeNull();
  });

  it('never reports an unrepresentable due instant as reached, even at the maximum asOf', () => {
    const added = Date.UTC(275760, 7, 20);
    const [s] = stateAt([sub(0, added, 500)], MAX_TIME_MS).budget.subscriptions;
    expect(s).toMatchObject({ reviewDueAt: null, costSignal: true, reviewAgeSignal: false, isLeak: false });
    const [atMax] = stateAt([sub(0, Date.UTC(275760, 7, 13), 500)], MAX_TIME_MS).budget.subscriptions;
    expect(atMax).toMatchObject({ reviewDueAt: MAX_TIME_MS, reviewAgeSignal: true, isLeak: true });
  });
});
