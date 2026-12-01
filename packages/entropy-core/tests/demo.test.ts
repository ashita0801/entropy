import { EventSchema, type DomainEvent } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import {
  createDemoSeed,
  createEngine,
  createInMemoryEventStore,
  DEMO_NOW,
  resetDemo,
  sortEvents,
  stateAt,
} from '../src/index';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe('demo seed (O-7, O-10)', () => {
  it('uses the approved fixed logical clock', () => {
    expect(DEMO_NOW).toBe(1_796_126_400_000);
    expect(DEMO_NOW).toBe(Date.UTC(2026, 11, 1, 12, 0, 0));
  });

  it('has the exact seven contract-valid events with stable IDs, zero-based seq and explicit times', () => {
    const seed = createDemoSeed();
    expect(seed.every((event) => EventSchema.safeParse(event).success)).toBe(true);
    expect(seed).toEqual([
      { id: 'demo-evt-01', seq: 0, occurredAt: DEMO_NOW - 6 * DAY_MS, entityId: 'demo-income-stipend', type: 'IncomeAdded', schemaVersion: 1, commandId: 'demo-command-01', payload: { amountCents: 320_000, label: 'Stipend' } },
      { id: 'demo-evt-02', seq: 1, occurredAt: DEMO_NOW - 5 * DAY_MS, entityId: 'demo-task-architecture', type: 'TaskCreated', schemaVersion: 1, commandId: 'demo-command-02', payload: { title: 'Submit Systems Architecture Draft', importance: 3, dueAt: DEMO_NOW + DAY_MS } },
      { id: 'demo-evt-03', seq: 2, occurredAt: DEMO_NOW - 4 * DAY_MS, entityId: 'demo-task-cloud-invoice', type: 'TaskCreated', schemaVersion: 1, commandId: 'demo-command-03', payload: { title: 'Pay Cloud Server Invoice', importance: 3, dueAt: DEMO_NOW - DAY_MS } },
      { id: 'demo-evt-04', seq: 3, occurredAt: DEMO_NOW - 4 * DAY_MS, entityId: 'demo-subscription-aetherstream', type: 'SubscriptionAdded', schemaVersion: 1, commandId: 'demo-command-04', payload: { name: 'AetherStream Ultra', amountCents: 1_800, cadence: 'monthly' } },
      { id: 'demo-evt-05', seq: 4, occurredAt: DEMO_NOW - 3 * DAY_MS, entityId: 'demo-subscription-dev-sandbox', type: 'SubscriptionAdded', schemaVersion: 1, commandId: 'demo-command-05', payload: { name: 'Unused Dev Sandbox', amountCents: 1_200, cadence: 'monthly' } },
      { id: 'demo-evt-06', seq: 5, occurredAt: DEMO_NOW - DAY_MS, entityId: 'demo-task-semester-notes', type: 'TaskCreated', schemaVersion: 1, commandId: 'demo-command-06', payload: { title: 'Review Semester Notes', importance: 2, dueAt: DEMO_NOW + 4 * DAY_MS } },
      { id: 'demo-evt-07', seq: 6, occurredAt: DEMO_NOW - 2 * HOUR_MS, entityId: 'demo-expense-takeout-supplies', type: 'ExpenseAdded', schemaVersion: 1, commandId: 'demo-command-07', payload: { amountCents: 14_500, label: 'Takeout and Supplies' } },
    ]);
  });

  it('is already in (occurredAt, seq) order, is frozen, and is identical on every call', () => {
    const seed = createDemoSeed();
    expect(sortEvents(seed)).toEqual(seed);
    expect(seed.every((event) => event.occurredAt <= DEMO_NOW)).toBe(true);
    expect(Object.isFrozen(seed)).toBe(true);
    expect(seed.every((event) => Object.isFrozen(event) && Object.isFrozen(event.payload))).toBe(true);
    const again = createDemoSeed();
    expect(again).toEqual(seed);
    expect(again).not.toBe(seed);
  });

  it('replays to the expected state at DEMO_NOW', () => {
    const state = stateAt(createDemoSeed(), DEMO_NOW);
    expect(state).toMatchObject({
      asOf: DEMO_NOW,
      eventCount: 7,
      budget: { incomeCents: 320_000, expenseCents: 14_500, recordedBalanceCents: 305_500, activeMonthlyCents: 3_000 },
    });
    expect(state.tasks.map(({ id, importance, status, overdue }) => ({ id, importance, status, overdue }))).toEqual([
      { id: 'demo-task-architecture', importance: 3, status: 'active', overdue: false },
      { id: 'demo-task-cloud-invoice', importance: 3, status: 'active', overdue: true },
      { id: 'demo-task-semester-notes', importance: 2, status: 'active', overdue: false },
    ]);
  });
});

describe('Reset Demo World and Start Empty World (O-9, E-13, EA-9)', () => {
  it('produces identical history and state on repeated resets, each in a fresh store', () => {
    const first = resetDemo();
    const second = resetDemo();
    expect(first.history()).toEqual(createDemoSeed());
    expect(second.history()).toEqual(first.history());
    expect(second.history()).not.toBe(first.history());
    expect(second.stateAt(DEMO_NOW)).toEqual(first.stateAt(DEMO_NOW));

    const before = second.history();
    expect(first.submit({ type: 'CompleteTask', commandId: 'c-done', issuedAt: DEMO_NOW, taskId: 'demo-task-architecture' }).status).toBe('accepted');
    expect(first.history()).toHaveLength(8);
    expect(second.history()).toBe(before);
    expect(second.history()).toHaveLength(7);
  });

  it('leaves a previously held store and its history unchanged', () => {
    const oldEngine = createEngine(createInMemoryEventStore());
    oldEngine.submit({ type: 'AddIncome', commandId: 'old', issuedAt: 1, entryId: 'old-entry', amountCents: 1, label: 'Existing history' });
    const oldHistory = oldEngine.history();
    const oldText = JSON.stringify(oldHistory);
    resetDemo();
    resetDemo();
    expect(oldEngine.history()).toBe(oldHistory);
    expect(JSON.stringify(oldEngine.history())).toBe(oldText);
  });

  it('keeps Start Empty World separate: a fresh store stays empty after a reset', () => {
    resetDemo();
    const empty = createEngine(createInMemoryEventStore());
    expect(empty.history()).toEqual([]);
    expect(empty.stateAt(DEMO_NOW)).toMatchObject({ eventCount: 0, tasks: [], budget: { entries: [], subscriptions: [] } });
  });

  it('rewinds and reads future times without changing or appending to the log', () => {
    const engine = resetDemo();
    const log = engine.history();
    const text = JSON.stringify(log);
    expect(engine.stateAt(DEMO_NOW - 5 * DAY_MS).eventCount).toBe(2);
    expect(engine.stateAt(DEMO_NOW - 4 * DAY_MS).eventCount).toBe(4);
    expect(engine.stateAt(DEMO_NOW + 30 * DAY_MS).eventCount).toBe(7);
    expect(engine.history()).toBe(log);
    expect(JSON.stringify(engine.history())).toBe(text);
  });
});

describe('subscription age since added (D-02 MVP proxy)', () => {
  const byName = (subs: readonly { name: string }[], name: string) => subs.find((s) => s.name === name);

  it('reports both demo subscriptions at DEMO_NOW: AetherStream 4 days, Dev Sandbox 3 days', () => {
    const { subscriptions } = stateAt(createDemoSeed(), DEMO_NOW).budget;
    expect(subscriptions.map(({ name, amountCents, status, startedAt, ageSinceAddedMs }) => ({ name, amountCents, status, startedAt, ageSinceAddedMs }))).toEqual([
      { name: 'AetherStream Ultra', amountCents: 1_800, status: 'active', startedAt: DEMO_NOW - 4 * DAY_MS, ageSinceAddedMs: 4 * DAY_MS },
      { name: 'Unused Dev Sandbox', amountCents: 1_200, status: 'active', startedAt: DEMO_NOW - 3 * DAY_MS, ageSinceAddedMs: 3 * DAY_MS },
    ]);
  });

  it('classifies both demo subscriptions at DEMO_NOW: cost signal yes, review-age signal no, not a leak', () => {
    const subs = stateAt(createDemoSeed(), DEMO_NOW).budget.subscriptions;
    expect(subs.map(({ name, reviewDueAt, costSignal, reviewAgeSignal, isLeak }) => ({ name, reviewDueAt, costSignal, reviewAgeSignal, isLeak }))).toEqual([
      { name: 'AetherStream Ultra', reviewDueAt: Date.UTC(2026, 11, 27, 12, 0, 0), costSignal: true, reviewAgeSignal: false, isLeak: false },
      { name: 'Unused Dev Sandbox', reviewDueAt: Date.UTC(2026, 11, 28, 12, 0, 0), costSignal: true, reviewAgeSignal: false, isLeak: false },
    ]);
  });

  it('classifies each demo subscription as a leak at its due instant if still active, and not 1 ms earlier', () => {
    const log = createDemoSeed();
    const aetherDue = Date.UTC(2026, 11, 27, 12, 0, 0);
    const sandboxDue = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(byName(stateAt(log, aetherDue - 1).budget.subscriptions, 'AetherStream Ultra')).toMatchObject({ reviewAgeSignal: false, isLeak: false });
    expect(byName(stateAt(log, aetherDue).budget.subscriptions, 'AetherStream Ultra')).toMatchObject({ reviewAgeSignal: true, isLeak: true });
    expect(byName(stateAt(log, aetherDue).budget.subscriptions, 'Unused Dev Sandbox')).toMatchObject({ reviewAgeSignal: false, isLeak: false });
    expect(byName(stateAt(log, sandboxDue).budget.subscriptions, 'Unused Dev Sandbox')).toMatchObject({ reviewAgeSignal: true, isLeak: true });
  });

  it('never cancels: a leak classification leaves the log and the status unchanged', () => {
    const engine = resetDemo();
    const log = engine.history();
    const sub = byName(engine.stateAt(Date.UTC(2027, 0, 15)).budget.subscriptions, 'AetherStream Ultra');
    expect(sub).toMatchObject({ isLeak: true, status: 'active' });
    expect(engine.history()).toBe(log);
  });

  it('respects historical asOf: only subscriptions added by then exist, aged from that asOf', () => {
    const subs = stateAt(createDemoSeed(), DEMO_NOW - 3.5 * DAY_MS).budget.subscriptions;
    expect(subs).toHaveLength(1);
    expect(byName(subs, 'AetherStream Ultra')).toMatchObject({ ageSinceAddedMs: 0.5 * DAY_MS });
    expect(stateAt(createDemoSeed(), DEMO_NOW - 4 * DAY_MS - 1).budget.subscriptions).toEqual([]);
  });

  it('keeps the creation age after cancellation; only the lifecycle status changes', () => {
    const engine = resetDemo();
    expect(engine.submit({ type: 'CancelSubscription', commandId: 'c-cancel', issuedAt: DEMO_NOW, subscriptionId: 'demo-subscription-dev-sandbox' }).status).toBe('accepted');
    const later = byName(engine.stateAt(DEMO_NOW + DAY_MS).budget.subscriptions, 'Unused Dev Sandbox');
    expect(later).toMatchObject({ status: 'cancelled', cancelledAt: DEMO_NOW, startedAt: DEMO_NOW - 3 * DAY_MS, ageSinceAddedMs: 4 * DAY_MS });
    const pastDue = byName(engine.stateAt(Date.UTC(2027, 0, 15)).budget.subscriptions, 'Unused Dev Sandbox');
    expect(pastDue).toMatchObject({ status: 'cancelled', costSignal: true, reviewAgeSignal: true, isLeak: false });
    expect(byName(engine.stateAt(DEMO_NOW - HOUR_MS).budget.subscriptions, 'Unused Dev Sandbox')).toMatchObject({ status: 'active' });
  });

  it('keeps recurring cost and age as independent signals', () => {
    const event = (seq: number, occurredAt: number, id: string, amountCents: number): DomainEvent => ({
      id: `e${seq}`, seq, occurredAt, entityId: id, type: 'SubscriptionAdded', schemaVersion: 1, commandId: `c${seq}`,
      payload: { name: id, amountCents, cadence: 'monthly' },
    });
    const subs = stateAt([event(0, 0, 'cheap-old', 100), event(1, 0, 'dear-old', 9_900), event(2, DAY_MS, 'cheap-new', 100)], 2 * DAY_MS).budget.subscriptions;
    expect(subs.map(({ id, amountCents, ageSinceAddedMs }) => [id, amountCents, ageSinceAddedMs])).toEqual([
      ['cheap-old', 100, 2 * DAY_MS],
      ['dear-old', 9_900, 2 * DAY_MS],
      ['cheap-new', 100, DAY_MS],
    ]);
  });

  it('is deterministic across replays', () => {
    expect(JSON.stringify(stateAt(createDemoSeed(), DEMO_NOW))).toBe(JSON.stringify(resetDemo().stateAt(DEMO_NOW)));
  });
});
