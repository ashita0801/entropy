import { describe, expect, it } from 'vitest';
import { CommandSchema, EventSchema, MONTHLY_BUDGET_ID } from '../src/index';

const base = { commandId: 'c', issuedAt: 0 };
const eventBase = { id: 'e', seq: 0, occurredAt: 0, entityId: 'x', schemaVersion: 1, commandId: 'c' };

describe('rename, monthly budget and ledger void contracts (approved 2026-12-02)', () => {
  it.each([
    ['RenameTask', { ...base, type: 'RenameTask', taskId: 't', title: 'New title' }],
    ['SetMonthlyBudgetLimit', { ...base, type: 'SetMonthlyBudgetLimit', limitCents: 50_000 }],
    ['VoidLedgerEntry', { ...base, type: 'VoidLedgerEntry', targetEventId: 'evt-3' }],
  ])('accepts %s', (_name, input) => {
    expect(CommandSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    ['a blank title', { ...base, type: 'RenameTask', taskId: 't', title: '   ' }],
    ['a zero limit', { ...base, type: 'SetMonthlyBudgetLimit', limitCents: 0 }],
    ['a fractional limit', { ...base, type: 'SetMonthlyBudgetLimit', limitCents: 10.5 }],
    ['a void without a target', { ...base, type: 'VoidLedgerEntry' }],
    ['a void carrying its own amount', { ...base, type: 'VoidLedgerEntry', targetEventId: 'e', amountCents: 5 }],
  ])('rejects %s', (_name, input) => {
    expect(CommandSchema.safeParse(input).success).toBe(false);
  });

  it('validates the new events', () => {
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskRenamed', payload: { previousTitle: 'a', title: 'b' } }).success).toBe(true);
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskRenamed', payload: { title: 'b' } }).success).toBe(false);
    expect(
      EventSchema.safeParse({ ...eventBase, entityId: MONTHLY_BUDGET_ID, type: 'MonthlyBudgetLimitSet', payload: { limitCents: 100 } }).success,
    ).toBe(true);
    expect(
      EventSchema.safeParse({ ...eventBase, type: 'LedgerEntryVoided', payload: { targetEventId: 'e1', kind: 'expense', amountCents: 100 } }).success,
    ).toBe(true);
    expect(
      EventSchema.safeParse({ ...eventBase, type: 'LedgerEntryVoided', payload: { targetEventId: 'e1', kind: 'refund', amountCents: 100 } }).success,
    ).toBe(false);
  });
});
