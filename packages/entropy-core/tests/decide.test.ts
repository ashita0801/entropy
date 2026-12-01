import { MAX_TIME_MS, type Command } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import { decide, stateForDecision } from '../src/decide';
import { createEngine, createInMemoryEventStore, stateAt } from '../src/index';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 9); // 1 Nov 2026 09:00 UTC

/** A log with an active subscription (added at T0) and a task due one day after T0. */
function seededLog() {
  const engine = createEngine(createInMemoryEventStore());
  for (const command of [
    { type: 'CreateTask', commandId: 'c1', issuedAt: T0, taskId: 'invoice', title: 'Pay invoice', importance: 3, dueAt: T0 + DAY },
    { type: 'AddSubscription', commandId: 'c2', issuedAt: T0, subscriptionId: 'sandbox', name: 'Sandbox', amountCents: 1_200, cadence: 'monthly' },
  ]) {
    expect(engine.submit(command).status).toBe('accepted');
  }
  return engine.history();
}

describe('decide evaluates state at the command time, not at MAX_TIME_MS', () => {
  it('sees the overdue task and the subscription age as of issuedAt', () => {
    const log = seededLog();
    const issuedAt = T0 + 2 * DAY;
    const command: Command = { type: 'CompleteTask', commandId: 'c3', issuedAt, taskId: 'invoice' };
    const state = stateForDecision(log, command);

    expect(state.asOf).toBe(issuedAt);
    expect(state.eventCount).toBe(log.length);
    expect(state.tasks[0]).toMatchObject({ status: 'active', overdue: true });
    expect(state.budget.subscriptions[0]).toMatchObject({
      status: 'active',
      ageSinceAddedMs: 2 * DAY,
      reviewDueAt: Date.UTC(2026, 11, 1, 9),
      costSignal: true,
      reviewAgeSignal: false,
      isLeak: false,
    });

    // What the old MAX_TIME_MS read would have seen: a far-future age and a leak.
    expect(stateAt(log, MAX_TIME_MS).budget.subscriptions[0]).toMatchObject({ reviewAgeSignal: true, isLeak: true });
  });

  it('reports the leak only once the decision time reaches the calendar-month due instant', () => {
    const log = seededLog();
    const due = Date.UTC(2026, 11, 1, 9);
    const before: Command = { type: 'CancelSubscription', commandId: 'c4', issuedAt: due - 1, subscriptionId: 'sandbox' };
    const at: Command = { ...before, issuedAt: due };
    expect(stateForDecision(log, before).budget.subscriptions[0]).toMatchObject({ isLeak: false });
    expect(stateForDecision(log, at).budget.subscriptions[0]).toMatchObject({ isLeak: true });
  });

  it('accepts completing the overdue task and cancelling the active subscription, dated at issuedAt', () => {
    const log = seededLog();
    const complete = decide(log, { type: 'CompleteTask', commandId: 'c5', issuedAt: T0 + 2 * DAY, taskId: 'invoice' });
    const cancel = decide(log, { type: 'CancelSubscription', commandId: 'c6', issuedAt: T0 + 2 * DAY, subscriptionId: 'sandbox' });
    expect(complete).toEqual({ ok: true, draft: { type: 'TaskCompleted', entityId: 'invoice', occurredAt: T0 + 2 * DAY, payload: {} } });
    expect(cancel).toEqual({ ok: true, draft: { type: 'SubscriptionCancelled', entityId: 'sandbox', occurredAt: T0 + 2 * DAY, payload: {} } });
  });

  it('includes every logged event even when issuedAt equals the latest event time', () => {
    const log = seededLog();
    const command: Command = { type: 'CompleteTask', commandId: 'c7', issuedAt: T0, taskId: 'invoice' };
    expect(stateForDecision(log, command).eventCount).toBe(log.length);
    expect(decide(log, command).ok).toBe(true);
  });
});
