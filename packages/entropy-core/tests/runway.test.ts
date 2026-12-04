/**
 * Runway estimate (DEC-38). Unit cases for each prerequisite, and Property 8 of the correctness spec
 * (`.kiro/specs/correctness/`, R8): a figure is never returned unless every prerequisite holds, and
 * when they all hold it equals an independent calculation from the raw log.
 *
 * Worked example used by the unit tests (asOf = 15 Dec 2026, so the window is Sep, Oct, Nov 2026):
 *   expenses Sep 300.00, Oct 600.00, Nov 900.00  -> average 600.00 per month
 *   one active subscription 100.00               -> monthly burn 700.00
 *   income 10,000.00 and the 1,800.00 of expenses -> funds 8,200.00
 *   runway = 8,200.00 / 700.00 = 11.714... months, shown as 11.7
 */
import type { DomainEvent } from '@entropy/contracts';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, createInMemoryEventStore, runwayEstimate, RUNWAY_POLICY, stateAt, type Engine, type WorldState } from '../src/index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (y: number, m: number, d = 1, h = 12) => Date.UTC(y, m - 1, d, h);
const ASOF = at(2026, 12, 15);

type Item = { at: number; command: Record<string, unknown> };

/** Builds a world from timed commands (sorted by time; the engine requires non-decreasing time). */
function worldOf(items: readonly Item[]): Engine {
  const engine = createEngine(createInMemoryEventStore());
  [...items].sort((a, b) => a.at - b.at).forEach((item, n) => {
    const result = engine.submit({ commandId: `r-${n}`, issuedAt: item.at, ...item.command });
    if (result.status !== 'accepted') throw new Error(`setup command ${n} ${item.command.type} was ${result.status}`);
  });
  return engine;
}

const expense = (when: number, cents: number, id = `e-${when}-${cents}`): Item => ({ at: when, command: { type: 'AddExpense', entryId: id, amountCents: cents, label: 'Spending' } });
const income = (when: number, cents: number, id = `i-${when}-${cents}`): Item => ({ at: when, command: { type: 'AddIncome', entryId: id, amountCents: cents, label: 'Pay' } });
const sub = (when: number, cents: number, id: string): Item => ({ at: when, command: { type: 'AddSubscription', subscriptionId: id, name: id, amountCents: cents, cadence: 'monthly' } });

/** The worked example: three complete months of expenses, funds and one subscription. */
function workedExample(): Item[] {
  return [
    income(at(2026, 8, 20), 1_000_000),
    expense(at(2026, 9, 10), 30_000),
    expense(at(2026, 10, 10), 60_000),
    expense(at(2026, 11, 10), 90_000),
    sub(at(2026, 11, 12), 10_000, 'music'),
  ];
}

const estimateOf = (engine: Engine, asOf = ASOF) => runwayEstimate(engine.stateAt(asOf));

describe('the policy', () => {
  it('requires three complete months', () => {
    expect(RUNWAY_POLICY.completeMonths).toBe(3);
  });
});

describe('history requirement', () => {
  it('three complete months with funds: an estimate, with the hand-worked numbers', () => {
    const view = estimateOf(worldOf(workedExample()));
    expect(view).toMatchObject({
      estimable: true,
      fundsCents: 820_000,
      averageMonthlyExpenseCents: 60_000,
      activeSubscriptionCents: 10_000,
      monthlyBurnCents: 70_000,
      windowStart: Date.UTC(2026, 8, 1),
      windowEnd: Date.UTC(2026, 11, 1),
    });
    if (view.estimable) {
      expect(view.months).toBeCloseTo(820_000 / 70_000, 12);
      expect(view.monthsRounded).toBe(11.7);
    }
  });

  it('no history at all: no estimate', () => {
    expect(estimateOf(worldOf([]))).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it.each([
    ['only Oct and Nov', [expense(at(2026, 10, 10), 60_000), expense(at(2026, 11, 10), 90_000)]],
    ['only Sep and Nov (October has none)', [expense(at(2026, 9, 10), 30_000), expense(at(2026, 11, 10), 90_000)]],
    ['only Sep and Oct', [expense(at(2026, 9, 10), 30_000), expense(at(2026, 10, 10), 60_000)]],
  ])('two of the three months have expenses (%s): no estimate', (_name, expenses) => {
    const items = [income(at(2026, 8, 20), 1_000_000), ...expenses];
    expect(estimateOf(worldOf(items))).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it('income alone is not spending history', () => {
    const items = [income(at(2026, 8, 20), 1_000_000), income(at(2026, 10, 1), 1_000_000), income(at(2026, 11, 1), 1_000_000)];
    expect(estimateOf(worldOf(items))).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it('the ledger must have started by the first instant of the window: 1 Sep 00:00 passes, one millisecond later does not', () => {
    const rest = [expense(at(2026, 9, 10), 30_000), expense(at(2026, 10, 10), 60_000), expense(at(2026, 11, 10), 90_000)];
    const from = (firstEntry: number) => worldOf([income(firstEntry, 1_000_000), ...rest]);
    expect(estimateOf(from(Date.UTC(2026, 8, 1))).estimable).toBe(true);
    expect(estimateOf(from(Date.UTC(2026, 8, 1) + 1))).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it('a voided entry still shows that the ledger had started', () => {
    const items = [income(at(2026, 8, 1), 1_000_000, 'early'), ...workedExample().slice(1)];
    // the early entry is the only thing before September, and is voided later: history is still long enough
    const engine = worldOf([...items, { at: at(2026, 11, 20), command: { type: 'VoidLedgerEntry', targetEventId: 'evt-1' } }]);
    expect(estimateOf(engine)).toMatchObject({ estimable: false, reason: 'funds-not-positive' });
  });
});

describe('what is counted as spending', () => {
  it('excludes voided expenses from the average', () => {
    const engine = worldOf([...workedExample(), expense(at(2026, 11, 11), 500_000, 'mistake')]);
    // before the void, the mistake lifts November to 5,900.00 and the average to (300 + 600 + 5,900) / 3 = 2,266.67
    const before = estimateOf(engine);
    expect(before.estimable && before.averageMonthlyExpenseCents).toBeCloseTo(680_000 / 3, 6);
    const mistake = engine.history().find((e) => e.entityId === 'mistake')!;
    expect(engine.submit({ type: 'VoidLedgerEntry', commandId: 'void-mistake', issuedAt: at(2026, 11, 12), targetEventId: mistake.id }).status).toBe('accepted');
    expect(estimateOf(engine)).toMatchObject({ estimable: true, averageMonthlyExpenseCents: 60_000, fundsCents: 820_000 });
  });

  it('a month whose only expense is voided no longer counts as history', () => {
    const engine = worldOf([
      income(at(2026, 8, 20), 1_000_000),
      expense(at(2026, 9, 10), 30_000, 'sep'),
      expense(at(2026, 10, 10), 60_000),
      expense(at(2026, 11, 10), 90_000),
      { at: at(2026, 11, 20), command: { type: 'VoidLedgerEntry', targetEventId: 'evt-2' } },
    ]);
    expect(engine.history()[1]?.entityId).toBe('sep');
    expect(estimateOf(engine)).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it('a void recorded after the viewed time does not apply yet', () => {
    const engine = worldOf([
      ...workedExample(),
      { at: at(2026, 12, 20), command: { type: 'VoidLedgerEntry', targetEventId: 'evt-2' } },
    ]);
    expect(estimateOf(engine, ASOF)).toMatchObject({ estimable: true, averageMonthlyExpenseCents: 60_000 });
    expect(estimateOf(engine, at(2026, 12, 21)).estimable).toBe(false); // evt-2 is the September expense
  });

  it('the current, incomplete month is not part of the average', () => {
    const base = estimateOf(worldOf(workedExample()));
    const withDecember = estimateOf(worldOf([...workedExample(), expense(at(2026, 12, 2), 500_000)]));
    expect(base.estimable && withDecember.estimable).toBe(true);
    if (base.estimable && withDecember.estimable) {
      expect(withDecember.averageMonthlyExpenseCents).toBe(base.averageMonthlyExpenseCents);
      // funds do fall with the real December expense, because the recorded balance includes it
      expect(withDecember.fundsCents).toBe(base.fundsCents - 500_000);
    }
  });

  it('expenses older than the window are not averaged in', () => {
    const view = estimateOf(worldOf([...workedExample(), expense(at(2026, 8, 25), 700_000)]));
    expect(view).toMatchObject({ estimable: true, averageMonthlyExpenseCents: 60_000 });
  });

  it('a month boundary is exact: 31 Aug 23:59:59.999 is outside, 1 Sep 00:00 is inside; 30 Nov 23:59:59.999 is inside, 1 Dec 00:00 is outside', () => {
    const items = [income(Date.UTC(2026, 7, 1), 5_000_000), expense(at(2026, 10, 10), 60_000), expense(at(2026, 11, 10), 60_000)];
    const view = (extra: Item[]) => estimateOf(worldOf([...items, ...extra]));
    expect(view([expense(Date.UTC(2026, 8, 1) - 1, 99_000)]).estimable).toBe(false); // last ms of August: September still empty
    expect(view([expense(Date.UTC(2026, 8, 1), 90_000)])).toMatchObject({ estimable: true, averageMonthlyExpenseCents: 70_000 });
    expect(view([expense(Date.UTC(2026, 8, 1), 90_000), expense(Date.UTC(2026, 11, 1) - 1, 30_000)])).toMatchObject({ averageMonthlyExpenseCents: 80_000 });
    expect(view([expense(Date.UTC(2026, 8, 1), 90_000), expense(Date.UTC(2026, 11, 1), 30_000)])).toMatchObject({ averageMonthlyExpenseCents: 70_000 });
  });

  it('works across a year boundary (viewed in February, window Nov, Dec, Jan)', () => {
    const view = estimateOf(
      worldOf([income(at(2026, 10, 1), 2_000_000), expense(at(2026, 11, 5), 30_000), expense(at(2026, 12, 5), 60_000), expense(at(2027, 1, 5), 90_000)]),
      at(2027, 2, 10),
    );
    expect(view).toMatchObject({ estimable: true, windowStart: Date.UTC(2026, 10, 1), windowEnd: Date.UTC(2027, 1, 1), averageMonthlyExpenseCents: 60_000 });
  });
});

describe('subscriptions', () => {
  it('active subscriptions are added to the monthly burn', () => {
    const view = estimateOf(worldOf([...workedExample(), sub(at(2026, 11, 13), 25_050, 'cloud')]));
    expect(view).toMatchObject({ estimable: true, activeSubscriptionCents: 35_050, monthlyBurnCents: 95_050 });
  });

  it('a cancelled subscription is not counted', () => {
    const engine = worldOf([...workedExample(), { at: at(2026, 11, 20), command: { type: 'CancelSubscription', subscriptionId: 'music' } }]);
    expect(estimateOf(engine)).toMatchObject({ estimable: true, activeSubscriptionCents: 0, monthlyBurnCents: 60_000 });
  });

  it('a subscription cancelled after the viewed time still counts at the viewed time', () => {
    const engine = worldOf([...workedExample(), { at: at(2026, 12, 20), command: { type: 'CancelSubscription', subscriptionId: 'music' } }]);
    expect(estimateOf(engine, ASOF)).toMatchObject({ activeSubscriptionCents: 10_000 });
    expect(estimateOf(engine, at(2026, 12, 21))).toMatchObject({ activeSubscriptionCents: 0 });
  });

  it('subscriptions alone are not spending history', () => {
    expect(estimateOf(worldOf([income(at(2026, 8, 1), 1_000_000), sub(at(2026, 8, 2), 10_000, 'music')]))).toEqual({ estimable: false, reason: 'history-too-short' });
  });

  it('cancelling a subscription lengthens the runway', () => {
    const before = estimateOf(worldOf(workedExample()));
    const after = estimateOf(worldOf([...workedExample(), { at: at(2026, 11, 20), command: { type: 'CancelSubscription', subscriptionId: 'music' } }]));
    expect(before.estimable && after.estimable).toBe(true);
    if (before.estimable && after.estimable) expect(after.months).toBeGreaterThan(before.months);
  });
});

describe('available funds', () => {
  const expensesOnly = [expense(at(2026, 9, 10), 30_000), expense(at(2026, 10, 10), 60_000), expense(at(2026, 11, 10), 90_000)];

  it('no income at all: the recorded balance is negative, so no estimate', () => {
    expect(estimateOf(worldOf([income(at(2026, 8, 1), 1, 'tiny'), ...expensesOnly]))).toEqual({ estimable: false, reason: 'funds-not-positive' });
  });

  it('a balance of exactly zero is not available funds', () => {
    expect(estimateOf(worldOf([income(at(2026, 8, 1), 180_000), ...expensesOnly]))).toEqual({ estimable: false, reason: 'funds-not-positive' });
  });

  it('one cent above zero is enough to estimate (a very short runway, not a refusal)', () => {
    const view = estimateOf(worldOf([income(at(2026, 8, 1), 180_001), ...expensesOnly]));
    expect(view).toMatchObject({ estimable: true, fundsCents: 1 });
    if (view.estimable) expect(view.monthsRounded).toBe(0);
  });

  it('budget limits and income are not cash: a huge limit changes nothing, and income counts only through the balance', () => {
    const base = worldOf([income(at(2026, 8, 1), 1_000_000), ...expensesOnly]);
    const withLimit = worldOf([income(at(2026, 8, 1), 1_000_000), ...expensesOnly, { at: at(2026, 11, 20), command: { type: 'SetMonthlyBudgetLimit', limitCents: 99_999_999 } }]);
    expect(estimateOf(withLimit)).toEqual(estimateOf(base));
  });
});

describe('unusual or invalid state is handled safely', () => {
  /** A real state, with the budget replaced, so impossible values can be tried. */
  function crafted(budget: Partial<WorldState['budget']>, entries: WorldState['budget']['entries']): WorldState {
    const real = stateAt([], ASOF);
    return { ...real, budget: { ...real.budget, entries, ...budget } };
  }
  const entry = (when: number, cents: number, kind: 'expense' | 'income' = 'expense', voided = false) => ({
    id: `x-${when}-${kind}`,
    kind,
    amountCents: cents,
    label: 'x',
    occurredAt: when,
    eventId: `evt-${when}`,
    voided,
    voidedAt: undefined,
  });
  // one entry on the first instant of each window month, so the ledger has started exactly at the window
  const threeMonths = (cents: number) => [entry(Date.UTC(2026, 8, 1), cents), entry(Date.UTC(2026, 9, 1), cents), entry(Date.UTC(2026, 10, 1), cents)];

  it('a zero burn (zero-amount expenses, no subscriptions) gives no estimate instead of dividing by zero', () => {
    expect(runwayEstimate(crafted({ recordedBalanceCents: 1_000, activeMonthlyCents: 0 }, threeMonths(0)))).toEqual({ estimable: false, reason: 'no-spending' });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -5])('funds of %s give no estimate', (funds) => {
    expect(runwayEstimate(crafted({ recordedBalanceCents: funds, activeMonthlyCents: 0 }, threeMonths(100)))).toEqual({ estimable: false, reason: 'funds-not-positive' });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('a burn of %s gives no estimate', (subs) => {
    const view = runwayEstimate(crafted({ recordedBalanceCents: 1_000, activeMonthlyCents: subs }, threeMonths(100)));
    expect(view.estimable).toBe(false);
  });

  it('an as-of time at the very start of time has no history', () => {
    expect(runwayEstimate({ ...stateAt([], 0) })).toEqual({ estimable: false, reason: 'history-too-short' });
  });
});

describe('determinism and purity', () => {
  it('the same history and time give the same answer, and nothing is written', () => {
    const engine = worldOf(workedExample());
    const before = JSON.stringify(engine.history());
    const first = estimateOf(engine);
    const second = estimateOf(engine);
    expect(second).toEqual(first);
    expect(estimateOf(worldOf(workedExample()))).toEqual(first);
    expect(JSON.stringify(engine.history())).toBe(before);
  });
});

// ---------- Property 8 ----------

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.INVARIANT_SEED ?? 20261202);
const RUNS = Number(env.INVARIANT_RUNS ?? 100);

/** First instant of the UTC month `offset` months from the one containing `ms`. */
const monthStartOf = (ms: number, offset: number) => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1);
};

/**
 * The oracle: the same rules as the policy, written separately from the raw log, never touching
 * `stateAt` or `runwayEstimate`. Returns the exact runway in months, or null when any prerequisite fails.
 */
function oracle(log: readonly DomainEvent[], t: number): number | null {
  const seen = log.filter((e) => e.occurredAt <= t);
  const voided = new Set(seen.flatMap((e) => (e.type === 'LedgerEntryVoided' ? [e.payload.targetEventId] : [])));
  const ledger = seen.filter((e) => e.type === 'IncomeAdded' || e.type === 'ExpenseAdded');
  if (ledger.length === 0) return null;
  const start = monthStartOf(t, -3);
  const end = monthStartOf(t, 0);
  if (Math.min(...ledger.map((e) => e.occurredAt)) > start) return null;
  const live = (e: DomainEvent) => !voided.has(e.id);
  const amount = (e: DomainEvent) => (e.type === 'IncomeAdded' || e.type === 'ExpenseAdded' ? e.payload.amountCents : 0);
  const expenses = ledger.filter((e) => e.type === 'ExpenseAdded' && live(e));
  const inMonth = (e: DomainEvent, k: number) => e.occurredAt >= monthStartOf(start, k) && e.occurredAt < monthStartOf(start, k + 1);
  for (const k of [0, 1, 2]) if (!expenses.some((e) => inMonth(e, k))) return null;
  const funds = ledger.filter(live).reduce((sum, e) => sum + (e.type === 'IncomeAdded' ? amount(e) : -amount(e)), 0);
  if (!(funds > 0)) return null;
  const cancelled = new Set(seen.filter((e) => e.type === 'SubscriptionCancelled').map((e) => e.entityId));
  const subs = seen.filter((e) => e.type === 'SubscriptionAdded' && !cancelled.has(e.entityId)).reduce((sum, e) => sum + (e.type === 'SubscriptionAdded' ? e.payload.amountCents : 0), 0);
  const burn = expenses.filter((e) => e.occurredAt >= start && e.occurredAt < end).reduce((sum, e) => sum + amount(e), 0) / 3 + subs;
  return burn > 0 ? funds / burn : null;
}

const baseMonth = Date.UTC(2027, 3, 1); // April 2027; entries fall in the five months before it

const historyArb = fc.record({
  // for each of the five months before April: expenses as (day, cents)
  expenses: fc.array(fc.array(fc.record({ day: fc.integer({ min: 0, max: 27 }), cents: fc.integer({ min: 1, max: 200_000 }) }), { maxLength: 3 }), { minLength: 5, maxLength: 5 }),
  incomes: fc.array(fc.record({ month: fc.integer({ min: 0, max: 4 }), day: fc.integer({ min: 0, max: 27 }), cents: fc.integer({ min: 1, max: 1_500_000 }) }), { maxLength: 4 }),
  subs: fc.array(fc.record({ month: fc.integer({ min: 0, max: 4 }), cents: fc.integer({ min: 1, max: 300_000 }), cancel: fc.boolean() }), { maxLength: 3 }),
  voids: fc.array(fc.nat(), { maxLength: 4 }),
  asOfDay: fc.integer({ min: 0, max: 27 }),
});

describe('Property 8 (validates R8.1, R8.2): runway only when every prerequisite holds', () => {
  it('Property 8 (validates R8.1, R8.2): a runway figure is returned if and only if three complete months of expenses, positive funds and a positive burn all hold, and then it equals the independent calculation', () => {
    const seen = { estimable: 0, refused: 0 };
    fc.assert(
      fc.property(historyArb, (h) => {
        const items: Item[] = [];
        h.expenses.forEach((month, m) => month.forEach((x, k) => items.push(expense(monthStartOf(baseMonth, m - 5) + x.day * DAY + 3 * HOUR, x.cents, `e-${m}-${k}`))));
        h.incomes.forEach((x, k) => items.push(income(monthStartOf(baseMonth, x.month - 5) + x.day * DAY + 1 * HOUR, x.cents, `i-${k}`)));
        h.subs.forEach((x, k) => items.push(sub(monthStartOf(baseMonth, x.month - 5) + 5 * HOUR, x.cents, `s-${k}`)));
        const engine = worldOf(items);
        // voids and cancellations come after everything else, still before the viewed month
        const lastAt = Math.max(0, ...engine.history().map((e) => e.occurredAt));
        const ids = engine.history().filter((e) => e.type === 'ExpenseAdded' || e.type === 'IncomeAdded').map((e) => e.id);
        let n = 0;
        const later = (command: Record<string, unknown>) => engine.submit({ commandId: `late-${++n}`, issuedAt: lastAt + n * HOUR, ...command });
        for (const pick of new Set(h.voids.map((v) => (ids.length ? v % ids.length : -1)))) if (pick >= 0) later({ type: 'VoidLedgerEntry', targetEventId: ids[pick] });
        h.subs.forEach((x, k) => x.cancel && later({ type: 'CancelSubscription', subscriptionId: `s-${k}` }));

        const log = engine.history();
        for (const t of [baseMonth + h.asOfDay * DAY + 12 * HOUR, baseMonth, baseMonth - 1, monthStartOf(baseMonth, -1) + 20 * DAY]) {
          const expected = oracle(log, t);
          const view = runwayEstimate(engine.stateAt(t));
          if (expected === null) {
            // The safety half: a missing prerequisite never yields a figure.
            expect({ t, estimable: view.estimable }).toEqual({ t, estimable: false });
            seen.refused += 1;
          } else {
            expect(view.estimable).toBe(true);
            if (view.estimable) {
              expect(view.months).toBeCloseTo(expected, 9);
              expect(Number.isFinite(view.months) && view.months > 0).toBe(true);
              expect(view.monthsRounded).toBe(Math.round(view.months * 10) / 10);
            }
            seen.estimable += 1;
          }
        }
      }),
      { seed: SEED, numRuns: RUNS },
    );
    // Coverage guard: both outcomes were really met.
    expect(seen.estimable).toBeGreaterThan(0);
    expect(seen.refused).toBeGreaterThan(0);
  });
});
