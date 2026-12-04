/**
 * The Main Demo carries three complete months of history so the runway estimate (DEC-38) appears, on
 * any load day. The Decay Demo stays separate and still refuses to estimate.
 *
 * Hand-worked figures at DEMO_NOW (1 Dec 2026 12:00 UTC; window Sep, Oct, Nov 2026), in cents:
 *   income   3 earlier salaries + the current one + freelance = 4 x 420,000 + 65,000     = 1,745,000
 *   expenses 4 rents 600,000 + 9 earlier groceries 93,745 + groceries 6,420 + coffee 850
 *            + the duplicate groceries 6,420 (still recorded, not yet voided)             =   707,435
 *   funds    1,745,000 - 707,435                                                          = 1,037,565
 *   window   rents Sep/Oct/Nov 450,000 + groceries (8,240 + 11,615 + 9,380 + 12,090 + 7,955 + 10,470 = 59,750)
 *            + 6,420 + 850 (30 Nov)                                                       =   517,020 -> / 3 = 172,340
 *   subs     125,000 + 799 + 299 + 4,500                                                  =   130,598
 *   burn     172,340 + 130,598 = 302,938;  runway = 1,037,565 / 302,938 = 3.425 -> 3.4 months
 *   after cancelling Atelier Pro Suite (125,000): burn 177,938; runway 5.83 -> 5.8 months
 */
import { describe, expect, it } from 'vitest';
import { createDecayDemoSeed, createEngine, createInMemoryEventStore, createShowcaseSeed, DEMO_NOW, demoAnchor, runwayEstimate, SHOWCASE_EVENT_COUNT, SHOWCASE_IDS, stateAt } from '../src/index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** An engine holding the Main Demo seed, so a real command can be added to it. */
function liveDemo() {
  const store = createInMemoryEventStore();
  for (const event of createShowcaseSeed()) store.append(event);
  return createEngine(store);
}

describe('Main Demo runway at DEMO_NOW', () => {
  const state = stateAt(createShowcaseSeed(), DEMO_NOW);

  it('has the hand-worked figures', () => {
    const view = runwayEstimate(state);
    expect(view).toMatchObject({
      estimable: true,
      fundsCents: 1_037_565,
      activeSubscriptionCents: 130_598,
      monthlyBurnCents: 302_938,
      monthsRounded: 3.4,
    });
    if (view.estimable) {
      expect(view.averageMonthlyExpenseCents).toBeCloseTo(172_340, 6);
      expect(view.months).toBeCloseTo(1_037_565 / 302_938, 9);
    }
  });

  it('has 41 events: the 26 current ones plus 15 of earlier history', () => {
    expect(createShowcaseSeed()).toHaveLength(SHOWCASE_EVENT_COUNT);
    expect(SHOWCASE_EVENT_COUNT).toBe(41);
  });

  it('the earlier history is ordinary income and expenses, all before the anchor and before the first subscription', () => {
    const log = createShowcaseSeed();
    const history = log.filter((e) => /showcase-history-/.test(e.entityId));
    expect(history).toHaveLength(15);
    expect(history.map((e) => e.type).sort()).toEqual([...Array(3).fill('IncomeAdded'), ...Array(12).fill('ExpenseAdded')].sort());
    for (const e of history) expect(e.occurredAt).toBeLessThan(DEMO_NOW - 13 * DAY);
  });

  it('cancelling the expensive subscription lengthens the runway to 5.8 months', () => {
    const live = liveDemo();
    const cancel = live.submit({ type: 'CancelSubscription', commandId: 'cancel-atelier', issuedAt: DEMO_NOW, subscriptionId: SHOWCASE_IDS.atelier });
    expect(cancel.status).toBe('accepted');
    expect(runwayEstimate(live.stateAt(DEMO_NOW))).toMatchObject({ estimable: true, activeSubscriptionCents: 5_598, monthlyBurnCents: 177_938, monthsRounded: 5.8 });
  });

  it('voiding the duplicate groceries raises the balance and the average falls only if it was in the window (it was in December, so only the balance moves)', () => {
    const live = liveDemo();
    const duplicate = live.history().find((e) => e.entityId === SHOWCASE_IDS.duplicate)!;
    expect(live.submit({ type: 'VoidLedgerEntry', commandId: 'void-dup', issuedAt: DEMO_NOW, targetEventId: duplicate.id }).status).toBe('accepted');
    expect(runwayEstimate(live.stateAt(DEMO_NOW))).toMatchObject({ estimable: true, fundsCents: 1_037_565 + 6_420, monthlyBurnCents: 302_938 });
  });
});

describe('Main Demo runway on any load day', () => {
  it('is estimable for every load hour across more than two years, including month ends and leap days', () => {
    let checked = 0;
    // a step that is not a whole number of days, so the load hour drifts through the day and every month boundary
    for (let t = DEMO_NOW; t < DEMO_NOW + 800 * DAY; t += DAY + 37 * 60_000) {
      const anchor = demoAnchor(t);
      const log = createShowcaseSeed(anchor);
      const view = runwayEstimate(stateAt(log, t));
      expect({ t: new Date(t).toISOString(), estimable: view.estimable }).toEqual({ t: new Date(t).toISOString(), estimable: true });
      if (view.estimable) {
        expect(view.months).toBeGreaterThan(0);
        expect(view.monthsRounded).toBeGreaterThan(0);
      }
      checked += 1;
    }
    expect(checked).toBeGreaterThan(600);
  });

  it('is estimable on the first and last day of every month of a year (the hardest alignments)', () => {
    for (let month = 0; month < 12; month += 1) {
      for (const day of [1, 28, 29, 30, 31]) {
        const t = Date.UTC(2027, month, day, 0, 5);
        if (new Date(t).getUTCMonth() !== month) continue; // 30 February does not exist
        const view = runwayEstimate(stateAt(createShowcaseSeed(demoAnchor(t)), t));
        expect({ t: new Date(t).toISOString(), estimable: view.estimable }).toEqual({ t: new Date(t).toISOString(), estimable: true });
      }
    }
  });
});

describe('the Decay Demo stays separate', () => {
  it('still says not yet estimable (too little history)', () => {
    const view = runwayEstimate(stateAt(createDecayDemoSeed(), DEMO_NOW));
    expect(view).toEqual({ estimable: false, reason: 'history-too-short' });
  });
});
