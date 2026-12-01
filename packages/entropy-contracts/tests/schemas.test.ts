import { describe, expect, it } from 'vitest';
import { CommandSchema, EventSchema, MAX_TIME_MS, TimeSchema } from '../src/index';

describe('@entropy/contracts schemas', () => {
  it('accepts a valid command and trims its text', () => {
    const parsed = CommandSchema.parse({ type: 'CreateTask', commandId: 'c1', issuedAt: 0, taskId: 't1', title: '  Write  ', importance: 3 });
    expect(parsed).toMatchObject({ title: 'Write', importance: 3 });
  });

  it.each([
    ['importance outside 1 to 3', { type: 'CreateTask', commandId: 'c', issuedAt: 0, taskId: 't', title: 'x', importance: 4 }],
    ['negative time', { type: 'CompleteTask', commandId: 'c', issuedAt: -1, taskId: 't' }],
    ['zero amount', { type: 'AddExpense', commandId: 'c', issuedAt: 0, entryId: 'e', amountCents: 0, label: 'x' }],
    ['unsupported cadence', { type: 'AddSubscription', commandId: 'c', issuedAt: 0, subscriptionId: 's', name: 'x', amountCents: 1, cadence: 'weekly' }],
  ])('rejects %s', (_name, input) => {
    expect(CommandSchema.safeParse(input).success).toBe(false);
  });

  it('accepts a valid event and rejects an unknown schema version', () => {
    const event = { id: 'evt-1', seq: 0, occurredAt: 0, entityId: 't1', schemaVersion: 1, commandId: 'c1', type: 'TaskCompleted', payload: {} };
    expect(EventSchema.safeParse(event).success).toBe(true);
    expect(EventSchema.safeParse({ ...event, schemaVersion: 2 }).success).toBe(false);
  });
});

describe('TimeSchema: integer epoch ms from 0 to the Date maximum', () => {
  it('pins the maximum to the JavaScript Date limit', () => {
    expect(MAX_TIME_MS).toBe(8_640_000_000_000_000);
    expect(new Date(MAX_TIME_MS).getTime()).toBe(MAX_TIME_MS);
    expect(Number.isNaN(new Date(MAX_TIME_MS + 1).getTime())).toBe(true);
  });

  it.each([
    ['zero', 0],
    ['a normal timestamp', 1_796_126_400_000],
    ['the maximum', 8_640_000_000_000_000],
  ])('accepts %s', (_name, value) => {
    expect(TimeSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ['one above the maximum', 8_640_000_000_000_001],
    ['a fraction', 1.5],
    ['a negative value', -1],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['NaN', Number.NaN],
  ])('rejects %s', (_name, value) => {
    expect(TimeSchema.safeParse(value).success).toBe(false);
  });

  it('applies the same rule to command and event time fields', () => {
    const tooLate = MAX_TIME_MS + 1;
    expect(CommandSchema.safeParse({ type: 'CompleteTask', commandId: 'c', issuedAt: tooLate, taskId: 't' }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: 'CreateTask', commandId: 'c', issuedAt: 0, taskId: 't', title: 'x', importance: 1, dueAt: tooLate }).success).toBe(false);
    const event = { id: 'e', seq: 0, entityId: 't', schemaVersion: 1, commandId: 'c', type: 'TaskCompleted', payload: {} };
    expect(EventSchema.safeParse({ ...event, occurredAt: MAX_TIME_MS }).success).toBe(true);
    expect(EventSchema.safeParse({ ...event, occurredAt: tooLate }).success).toBe(false);
  });
});
