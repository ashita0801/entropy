import { describe, expect, it } from 'vitest';
import { CommandEnvelopeSchema, CommandSchema, EventSchema } from '../src/index';

const base = { commandId: 'c', issuedAt: 0 };
const eventBase = { id: 'e', seq: 0, occurredAt: 0, entityId: 't', schemaVersion: 1, commandId: 'c' };

describe('contract extensions approved 2026-12-02', () => {
  it.each([
    ['PostponeTask', { ...base, type: 'PostponeTask', taskId: 't' }],
    ['RescheduleTask', { ...base, type: 'RescheduleTask', taskId: 't', dueAt: 10 }],
    ['RestoreTaskPostponement', { ...base, type: 'RestoreTaskPostponement', taskId: 't', postponementEventId: 'evt-2' }],
    ['StartFocusSession without task', { ...base, type: 'StartFocusSession', sessionId: 's' }],
    ['StartFocusSession with task', { ...base, type: 'StartFocusSession', sessionId: 's', taskId: 't' }],
    ['PauseFocusSession', { ...base, type: 'PauseFocusSession', sessionId: 's' }],
    ['ResumeFocusSession', { ...base, type: 'ResumeFocusSession', sessionId: 's' }],
    ['EndFocusSession', { ...base, type: 'EndFocusSession', sessionId: 's' }],
    ['CreateTask with a bill and due date', { ...base, type: 'CreateTask', taskId: 't', title: 'Rent', importance: 3, dueAt: 5, bill: { amountCents: 100 } }],
  ])('accepts %s', (_name, input) => {
    expect(CommandSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    ['a bill without a due date', { ...base, type: 'CreateTask', taskId: 't', title: 'Rent', importance: 3, bill: { amountCents: 100 } }],
    ['a zero bill amount', { ...base, type: 'CreateTask', taskId: 't', title: 'Rent', importance: 3, dueAt: 5, bill: { amountCents: 0 } }],
    ['a fractional bill amount', { ...base, type: 'CreateTask', taskId: 't', title: 'Rent', importance: 3, dueAt: 5, bill: { amountCents: 1.5 } }],
    ['a postpone carrying its own date', { ...base, type: 'PostponeTask', taskId: 't', dueAt: 5 }],
    ['a reschedule without a date', { ...base, type: 'RescheduleTask', taskId: 't' }],
    ['a restore without a postponement id', { ...base, type: 'RestoreTaskPostponement', taskId: 't' }],
  ])('rejects %s', (_name, input) => {
    expect(CommandSchema.safeParse(input).success).toBe(false);
  });

  it('keeps first-slice events valid and validates the new events', () => {
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskCreated', payload: { title: 'x', importance: 1 } }).success).toBe(true);
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskCreated', payload: { title: 'x', importance: 1, bill: { amountCents: 5 } } }).success).toBe(false);
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskPostponed', payload: { previousDueAt: 1, newDueAt: 2 } }).success).toBe(true);
    expect(EventSchema.safeParse({ ...eventBase, type: 'TaskRescheduled', payload: { newDueAt: 2 } }).success).toBe(true);
    expect(
      EventSchema.safeParse({ ...eventBase, type: 'TaskPostponementRestored', payload: { postponementEventId: 'evt-1', restoredDueAt: 1 } }).success,
    ).toBe(true);
    expect(EventSchema.safeParse({ ...eventBase, type: 'FocusSessionStarted', payload: {} }).success).toBe(true);
    expect(EventSchema.safeParse({ ...eventBase, type: 'FocusSessionEnded', payload: {} }).success).toBe(true);
  });

  it('requires world and generation identity on the repository envelope', () => {
    const command = { ...base, type: 'CompleteTask', taskId: 't' };
    expect(CommandEnvelopeSchema.safeParse({ worldId: 'w', generationId: 'g1', command }).success).toBe(true);
    expect(CommandEnvelopeSchema.safeParse({ worldId: 'w', command }).success).toBe(false);
    expect(CommandEnvelopeSchema.safeParse({ generationId: 'g1', command }).success).toBe(false);
  });
});
