import type { Command } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import {
  createEngine,
  createInMemoryEventStore,
  explainEvent,
  monthlyBudget,
  previewCancellation,
  type Engine,
} from '../src/index';

const DAY = 24 * 60 * 60 * 1000;
/** 2026-12-10 00:00 UTC. */
const DEC_10 = Date.UTC(2026, 11, 10);
let n = 0;
const id = () => `cmd-${++n}`;

type Input = Command extends infer C ? (C extends unknown ? Omit<C, 'commandId'> : never) : never;
function submit(engine: Engine, input: Input) {
  return engine.submit({ ...input, commandId: id() } as Command);
}
function accepted(engine: Engine, input: Input) {
  const result = submit(engine, input);
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${JSON.stringify(result)}`);
  return result.event;
}
const fresh = () => createEngine(createInMemoryEventStore());

describe('RenameTask', () => {
  it('renames an active task and records the previous title', () => {
    const engine = fresh();
    accepted(engine, { type: 'CreateTask', issuedAt: 0, taskId: 't', title: 'Draft', importance: 2 });
    const event = accepted(engine, { type: 'RenameTask', issuedAt: 10, taskId: 't', title: '  Final draft ' });
    expect(event).toMatchObject({ type: 'TaskRenamed', entityId: 't', payload: { previousTitle: 'Draft', title: 'Final draft' } });
    expect(engine.stateAt(10).tasks[0]!.title).toBe('Final draft');
    // Rewind: before the rename the old title is shown.
    expect(engine.stateAt(5).tasks[0]!.title).toBe('Draft');
    expect(explainEvent(engine.history(), event.id)?.changes).toEqual([{ field: 'title', before: 'Draft', after: 'Final draft' }]);
  });

  it('rejects the same title, a closed task and a missing task without appending', () => {
    const engine = fresh();
    accepted(engine, { type: 'CreateTask', issuedAt: 0, taskId: 't', title: 'Draft', importance: 2 });
    expect(submit(engine, { type: 'RenameTask', issuedAt: 1, taskId: 't', title: 'Draft' }).status).toBe('rejected');
    expect(submit(engine, { type: 'RenameTask', issuedAt: 1, taskId: 'missing', title: 'X' }).status).toBe('rejected');
    accepted(engine, { type: 'CompleteTask', issuedAt: 2, taskId: 't' });
    expect(submit(engine, { type: 'RenameTask', issuedAt: 3, taskId: 't', title: 'X' }).status).toBe('rejected');
    expect(engine.history()).toHaveLength(2);
  });
});

describe('VoidLedgerEntry (append-only reversal)', () => {
  it('reverses the exact amount of the target event and keeps the original in history', () => {
    const engine = fresh();
    const income = accepted(engine, { type: 'AddIncome', issuedAt: 0, entryId: 'i', amountCents: 100_000, label: 'Stipend' });
    const expense = accepted(engine, { type: 'AddExpense', issuedAt: 1, entryId: 'x', amountCents: 4_550, label: 'Typo' });
    const voided = accepted(engine, { type: 'VoidLedgerEntry', issuedAt: 2, targetEventId: expense.id });
    expect(voided).toMatchObject({
      type: 'LedgerEntryVoided',
      entityId: 'x',
      payload: { targetEventId: expense.id, kind: 'expense', amountCents: 4_550 },
    });
    const after = engine.stateAt(2).budget;
    expect(after).toMatchObject({ incomeCents: 100_000, expenseCents: 0, recordedBalanceCents: 100_000 });
    expect(after.entries.find((e) => e.id === 'x')).toMatchObject({ voided: true, voidedAt: 2, amountCents: 4_550 });
    // History is unchanged: three events, the original expense still present.
    expect(engine.history().map((e) => e.type)).toEqual(['IncomeAdded', 'ExpenseAdded', 'LedgerEntryVoided']);
    // Rewind before the void shows the expense counted.
    expect(engine.stateAt(1).budget.expenseCents).toBe(4_550);
    // Engine Lens cause chain shows the reversal.
    expect(explainEvent(engine.history(), voided.id)?.changes).toContainEqual({ field: 'expenseCents', before: 4_550, after: 0 });
    // Income can be voided too.
    accepted(engine, { type: 'VoidLedgerEntry', issuedAt: 3, targetEventId: income.id });
    expect(engine.stateAt(3).budget.recordedBalanceCents).toBe(0);
  });

  it('rejects a second void, a non-ledger target and an unknown event without appending', () => {
    const engine = fresh();
    const expense = accepted(engine, { type: 'AddExpense', issuedAt: 0, entryId: 'x', amountCents: 500, label: 'Tea' });
    const task = accepted(engine, { type: 'CreateTask', issuedAt: 1, taskId: 't', title: 'T', importance: 1 });
    accepted(engine, { type: 'VoidLedgerEntry', issuedAt: 2, targetEventId: expense.id });
    expect(submit(engine, { type: 'VoidLedgerEntry', issuedAt: 3, targetEventId: expense.id }).status).toBe('rejected');
    expect(submit(engine, { type: 'VoidLedgerEntry', issuedAt: 3, targetEventId: task.id }).status).toBe('rejected');
    expect(submit(engine, { type: 'VoidLedgerEntry', issuedAt: 3, targetEventId: 'nope' }).status).toBe('rejected');
    expect(engine.history()).toHaveLength(3);
  });
});

describe('monthly budget', () => {
  it('compares the limit with recorded expenses this UTC month plus active subscriptions, kept separate', () => {
    const engine = fresh();
    const nov = Date.UTC(2026, 10, 20);
    accepted(engine, { type: 'AddExpense', issuedAt: nov, entryId: 'old', amountCents: 9_999, label: 'November' });
    accepted(engine, { type: 'AddSubscription', issuedAt: nov, subscriptionId: 's', name: 'Stream', amountCents: 1_800, cadence: 'monthly' });
    accepted(engine, { type: 'AddExpense', issuedAt: DEC_10, entryId: 'a', amountCents: 3_000, label: 'Books' });
    const typo = accepted(engine, { type: 'AddExpense', issuedAt: DEC_10, entryId: 'b', amountCents: 70_000, label: 'Typo' });
    accepted(engine, { type: 'VoidLedgerEntry', issuedAt: DEC_10, targetEventId: typo.id });
    accepted(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: DEC_10, limitCents: 4_000 });

    const view = monthlyBudget(engine.stateAt(DEC_10 + DAY));
    expect(view).toMatchObject({
      limitCents: 4_000,
      periodStart: Date.UTC(2026, 11, 1),
      periodEnd: Date.UTC(2027, 0, 1),
      recordedExpenseCents: 3_000,
      activeSubscriptionCents: 1_800,
      committedCents: 4_800,
      remainingCents: -800,
      over: true,
    });
    // Subscriptions are never turned into expense entries.
    expect(engine.history().filter((e) => e.type === 'ExpenseAdded')).toHaveLength(3);
  });

  it('records the previous limit and rejects an unchanged limit', () => {
    const engine = fresh();
    expect(monthlyBudget(engine.stateAt(0))).toMatchObject({ limitCents: undefined, remainingCents: undefined, over: false });
    const first = accepted(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: 0, limitCents: 1_000 });
    expect(first.payload).toEqual({ limitCents: 1_000 });
    expect(submit(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: 1, limitCents: 1_000 }).status).toBe('rejected');
    const second = accepted(engine, { type: 'SetMonthlyBudgetLimit', issuedAt: 2, limitCents: 2_000 });
    expect(second.payload).toEqual({ limitCents: 2_000, previousLimitCents: 1_000 });
    expect(engine.stateAt(1).budget.monthlyLimitCents).toBe(1_000);
  });
});

describe('previewCancellation ("What if I cancel?")', () => {
  it('reports avoided charges and the new commitment without changing history', () => {
    const engine = fresh();
    const start = Date.UTC(2026, 10, 15);
    accepted(engine, { type: 'AddIncome', issuedAt: start, entryId: 'i', amountCents: 36_000, label: 'Pay' });
    accepted(engine, { type: 'AddSubscription', issuedAt: start, subscriptionId: 'a', name: 'A', amountCents: 1_800, cadence: 'monthly' });
    accepted(engine, { type: 'AddSubscription', issuedAt: start, subscriptionId: 'b', name: 'B', amountCents: 1_200, cadence: 'monthly' });
    const log = engine.history();
    const before = JSON.stringify(log);
    const from = DEC_10;
    const preview = previewCancellation(log, 'a', { fromAsOf: from, toAsOf: Date.UTC(2027, 2, 10) });
    expect(preview).toMatchObject({
      hypothetical: true,
      name: 'A',
      avoidedCents: 3 * 1_800, // Dec 15, Jan 15, Feb 15
      avoidedWorkHours: (3 * 1_800) / 2_500,
      monthlyBeforeCents: 3_000,
      monthlyAfterCents: 1_200,
      coverageBeforeMonths: 12,
      coverageAfterMonths: 30,
    });
    expect(preview?.avoidedCharges.map((c) => c.chargeAt)).toEqual([
      Date.UTC(2026, 11, 15),
      Date.UTC(2027, 0, 15),
      Date.UTC(2027, 1, 15),
    ]);
    expect(JSON.stringify(engine.history())).toBe(before);
    expect(engine.stateAt(from).budget.subscriptions.every((s) => s.status === 'active')).toBe(true);
  });

  it('returns undefined for a cancelled or unknown subscription', () => {
    const engine = fresh();
    accepted(engine, { type: 'AddSubscription', issuedAt: 0, subscriptionId: 'a', name: 'A', amountCents: 100, cadence: 'monthly' });
    accepted(engine, { type: 'CancelSubscription', issuedAt: 1, subscriptionId: 'a' });
    expect(previewCancellation(engine.history(), 'a', { fromAsOf: 2, toAsOf: 100 * DAY })).toBeUndefined();
    expect(previewCancellation(engine.history(), 'zzz', { fromAsOf: 2, toAsOf: 100 * DAY })).toBeUndefined();
  });
});
