/**
 * Edge cases found missing by docs/TEST_PLAN.md (2026-12-03): month boundaries of the monthly
 * budget, Engine Lens explanations of the newer events, and ghost-diff cases in the past.
 */
import { describe, expect, it } from 'vitest';
import { createEngine, createInMemoryEventStore, DEMO_NOW, explainEvent, ghostDiff, monthlyBudget, resetDemo, type Engine } from '../src/index';

const DEC_1 = Date.UTC(2026, 11, 1);
let n = 0;
const ok = (engine: Engine, input: Record<string, unknown>) => {
  const result = engine.submit({ commandId: `g-${++n}`, ...input });
  if (result.status !== 'accepted') throw new Error(JSON.stringify(result));
  return result.event;
};

describe('monthly budget month boundaries', () => {
  it('counts an expense at exactly 00:00 UTC on the 1st, not one a millisecond earlier', () => {
    const engine = createEngine(createInMemoryEventStore());
    ok(engine, { type: 'AddExpense', issuedAt: DEC_1 - 1, entryId: 'nov', amountCents: 1_000, label: 'November' });
    ok(engine, { type: 'AddExpense', issuedAt: DEC_1, entryId: 'dec', amountCents: 2_000, label: 'December' });
    expect(monthlyBudget(engine.stateAt(DEC_1 + 5)).recordedExpenseCents).toBe(2_000);
    expect(monthlyBudget(engine.stateAt(DEC_1 - 1)).recordedExpenseCents).toBe(1_000);
  });

  it('a cancelled subscription stops counting against the limit; exactly at the limit is not over', () => {
    const engine = createEngine(createInMemoryEventStore());
    ok(engine, { type: 'AddSubscription', issuedAt: DEC_1, subscriptionId: 's', name: 'S', amountCents: 3_000, cadence: 'monthly' });
    ok(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: DEC_1, limitCents: 3_000 });
    expect(monthlyBudget(engine.stateAt(DEC_1))).toMatchObject({ committedCents: 3_000, remainingCents: 0, over: false });
    ok(engine, { type: 'CancelSubscription', issuedAt: DEC_1 + 1, subscriptionId: 's' });
    expect(monthlyBudget(engine.stateAt(DEC_1 + 1))).toMatchObject({ activeSubscriptionCents: 0, remainingCents: 3_000 });
  });
});

describe('Engine Lens explanations of newer events', () => {
  it('a budget limit change names the budget and shows the old and new limit', () => {
    const engine = createEngine(createInMemoryEventStore());
    ok(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: 0, limitCents: 1_000 });
    const second = ok(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: 1, limitCents: 2_500 });
    expect(explainEvent(engine.history(), second.id)).toMatchObject({
      entityKind: 'ledger',
      entityName: 'Monthly budget',
      changes: [{ field: 'monthlyLimitCents', before: 1_000, after: 2_500 }],
    });
  });

  it('an unknown event ID explains nothing', () => {
    expect(explainEvent(resetDemo().history(), 'no-such-event')).toBeUndefined();
  });
});

describe('ghost diff in the past', () => {
  it('reports tasks closed and subscriptions cancelled after the viewed time', () => {
    const engine = resetDemo();
    ok(engine, { type: 'CompleteTask', issuedAt: DEMO_NOW, taskId: 'demo-task-architecture' });
    ok(engine, { type: 'CancelSubscription', issuedAt: DEMO_NOW, subscriptionId: 'demo-subscription-aetherstream' });
    const diff = ghostDiff(engine.history(), DEMO_NOW + 1, DEMO_NOW - 1);
    expect(diff.direction).toBe('later');
    expect(diff.changes).toEqual(
      expect.arrayContaining([
        { kind: 'task-closed', subject: 'Submit Systems Architecture Draft' },
        { kind: 'subscription-cancelled', subject: 'AetherStream Ultra' },
      ]),
    );
  });
});
