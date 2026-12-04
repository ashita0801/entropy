import { createEngine, createInMemoryEventStore } from '@entropy/core';
import { describe, expect, it } from 'vitest';
import { PLAIN_MESSAGES, plainReason } from './plainReason';

/** The real refusal the engine gives for a command, so the test follows the schema's actual wording. */
function refusal(command: Record<string, unknown>): string {
  const result = createEngine(createInMemoryEventStore()).submit({ commandId: 'c', issuedAt: Date.UTC(2026, 11, 1), ...command });
  if (result.status !== 'rejected') throw new Error(`expected a rejection, got ${result.status}`);
  return result.reason;
}

describe('plainReason', () => {
  it.each([
    ['blank expense label', { type: 'AddExpense', entryId: 'e', amountCents: 100, label: '  ' }, PLAIN_MESSAGES.label],
    ['zero expense amount', { type: 'AddExpense', entryId: 'e', amountCents: 0, label: 'Tea' }, PLAIN_MESSAGES.amount],
    ['blank subscription name', { type: 'AddSubscription', subscriptionId: 's', name: ' ', amountCents: 100, cadence: 'monthly' }, PLAIN_MESSAGES.name],
    ['zero subscription amount', { type: 'AddSubscription', subscriptionId: 's', name: 'S', amountCents: 0, cadence: 'monthly' }, PLAIN_MESSAGES.amount],
    ['zero budget limit', { type: 'SetMonthlyBudgetLimit', limitCents: 0 }, PLAIN_MESSAGES.amount],
    ['blank task title', { type: 'CreateTask', taskId: 't', title: '', importance: 2 }, PLAIN_MESSAGES.title],
    ['blank rename', { type: 'RenameTask', taskId: 't', title: '   ' }, PLAIN_MESSAGES.title],
    ['bill without a due date', { type: 'CreateTask', taskId: 't', title: 'Pay', importance: 2, bill: { amountCents: 500 } }, PLAIN_MESSAGES.billNeedsDate],
    ['zero bill', { type: 'CreateTask', taskId: 't', title: 'Pay', importance: 2, dueAt: Date.UTC(2026, 11, 5), bill: { amountCents: 0 } }, PLAIN_MESSAGES.amount],
    ['reschedule outside the date range', { type: 'RescheduleTask', taskId: 't', dueAt: -5 }, PLAIN_MESSAGES.date],
    ['unknown field', { type: 'CreateTask', taskId: 't', title: 'A', importance: 2, colour: 'red' }, PLAIN_MESSAGES.other],
  ])('%s gets a plain message', (_name, command, expected) => {
    const raw = refusal(command);
    expect(raw.startsWith('Invalid command.')).toBe(true);
    expect(plainReason(raw)).toBe(expected);
  });

  it("passes the engine's own readable rule messages through unchanged", () => {
    const engine = createEngine(createInMemoryEventStore());
    const result = engine.submit({ type: 'CompleteTask', commandId: 'c', issuedAt: 0, taskId: 'missing' });
    const reason = result.status === 'rejected' ? result.reason : '';
    expect(reason).toBe('Task missing does not exist.');
    expect(plainReason(reason)).toBe(reason);
    expect(plainReason('Task "Report" already has that title.')).toBe('Task "Report" already has that title.');
  });

  it('never returns developer wording', () => {
    for (const raw of ['Invalid command. ', 'Invalid command. unknown error', 'Invalid command. a.b.c: Expected string']) {
      expect(plainReason(raw)).not.toContain('Invalid command');
    }
  });
});
