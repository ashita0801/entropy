import { describe, expect, it } from 'vitest';
import {
  commitmentCoverageMonths,
  createDemoSeed,
  createEngine,
  createInMemoryEventStore,
  DEMO_NOW,
  explainEvent,
  PRICE_IN_TIME_POLICY,
  project,
  resetDemo,
  stateAt,
  workHours,
} from '../src/index';

const DAY = 24 * 60 * 60 * 1000;

describe('project (future, hypothetical)', () => {
  it('never appends events and returning to now reproduces the factual state', () => {
    const engine = resetDemo();
    const before = JSON.stringify(engine.history());
    const projection = project(engine.history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + 14 * DAY });
    expect(projection.hypothetical).toBe(true);
    expect(JSON.stringify(engine.history())).toBe(before);
    expect(stateAt(engine.history(), DEMO_NOW)).toEqual(projection.from);
  });

  it('evaluates time-derived values at the target time from real events only', () => {
    const p = project(resetDemo().history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + 2 * DAY });
    expect(p.at.eventCount).toBe(7);
    expect(p.at.tasks.find((t) => t.id === 'demo-task-architecture')?.overdue).toBe(true);
  });

  it('projects monthly charges anchored at SubscriptionAdded, outside the event history', () => {
    const p = project(createDemoSeed(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + 30 * DAY });
    expect(p.charges.map((c) => [c.name, c.chargeAt])).toEqual([
      ['AetherStream Ultra', Date.UTC(2026, 11, 27, 12)],
      ['Unused Dev Sandbox', Date.UTC(2026, 11, 28, 12)],
    ]);
    expect(p.projectedOutflowCents).toBe(3_000);
    expect(p.at.budget.expenseCents).toBe(14_500);
  });

  it('clamps each month independently to month end and stops at cancellation', () => {
    const engine = createEngine(createInMemoryEventStore());
    const jan31 = Date.UTC(2027, 0, 31, 9);
    engine.submit({ type: 'AddSubscription', commandId: 'a', issuedAt: jan31, subscriptionId: 's', name: 'S', amountCents: 100, cadence: 'monthly' });
    const p = project(engine.history(), { fromAsOf: jan31, toAsOf: Date.UTC(2027, 4, 1) });
    expect(p.charges.map((c) => c.chargeAt)).toEqual([Date.UTC(2027, 1, 28, 9), Date.UTC(2027, 2, 31, 9), Date.UTC(2027, 3, 30, 9)]);
    engine.submit({ type: 'CancelSubscription', commandId: 'b', issuedAt: Date.UTC(2027, 2, 1), subscriptionId: 's' });
    const after = project(engine.history(), { fromAsOf: Date.UTC(2027, 2, 1), toAsOf: Date.UTC(2027, 4, 1) });
    expect(after.charges).toEqual([]);
  });

  it('rejects a reversed range', () => {
    expect(() => project([], { fromAsOf: 10, toAsOf: 5 })).toThrow(RangeError);
  });
});

describe('Price in Time (Option B)', () => {
  function billed() {
    const engine = createEngine(createInMemoryEventStore());
    engine.submit({ type: 'CreateTask', commandId: 'c', issuedAt: 0, taskId: 'rent', title: 'Rent', importance: 3, dueAt: 10 * DAY, bill: { amountCents: 50_000 } });
    engine.submit({ type: 'CreateTask', commandId: 'd', issuedAt: 0, taskId: 'plain', title: 'Pay the bill', importance: 3, dueAt: 10 * DAY });
    return engine;
  }

  it('uses the approved illustrative values and full-precision work-hours', () => {
    expect(PRICE_IN_TIME_POLICY).toMatchObject({ hourlyValueCents: 2_500, lateFeeCents: 1_500 });
    expect(workHours(1_800)).toBeCloseTo(0.72, 10);
    expect(workHours(1_500)).toBe(0.6);
  });

  it('one flat fee only after the due time, only for explicit bills, never compounding', () => {
    const log = billed().history();
    expect(project(log, { fromAsOf: DAY, toAsOf: 10 * DAY }).lateFees).toEqual([]);
    const late = project(log, { fromAsOf: DAY, toAsOf: 10 * DAY + 1 }).lateFees;
    expect(late.map((f) => [f.taskId, f.feeCents])).toEqual([['rent', 1_500]]);
    expect(project(log, { fromAsOf: DAY, toAsOf: 40 * DAY }).lateFees).toHaveLength(1);
  });

  it('postponing moves the fee; completing removes it and records no payment', () => {
    const engine = billed();
    engine.submit({ type: 'PostponeTask', commandId: 'p', issuedAt: DAY, taskId: 'rent' });
    expect(project(engine.history(), { fromAsOf: DAY, toAsOf: 10 * DAY + 1 }).lateFees).toEqual([]);
    engine.submit({ type: 'CompleteTask', commandId: 'q', issuedAt: DAY, taskId: 'rent' });
    const p = project(engine.history(), { fromAsOf: DAY, toAsOf: 30 * DAY });
    expect(p.lateFees).toEqual([]);
    expect(p.from.budget.expenseCents).toBe(0);
  });
});

describe('commitment coverage', () => {
  it('divides the recorded balance by monthly commitments, or is null', () => {
    const state = stateAt(createDemoSeed(), DEMO_NOW);
    expect(commitmentCoverageMonths(state)).toBeCloseTo(305_500 / 3_000);
    expect(commitmentCoverageMonths(stateAt([], 0))).toBeNull();
  });
});

describe('explainEvent (Engine Lens)', () => {
  it('reports the real before and after values of the affected entity and the policy', () => {
    const engine = resetDemo();
    const p = engine.submit({ type: 'PostponeTask', commandId: 'p', issuedAt: DEMO_NOW, taskId: 'demo-task-cloud-invoice' });
    if (p.status !== 'accepted') throw new Error('setup');
    const e = explainEvent(engine.history(), p.event.id)!;
    expect(e).toMatchObject({ entityKind: 'task', entityName: 'Pay Cloud Server Invoice', policy: { id: 'postpone-default' } });
    expect(e.changes).toEqual(
      expect.arrayContaining([
        { field: 'dueAt', before: DEMO_NOW - DAY, after: DEMO_NOW + DAY },
        { field: 'overdue', before: true, after: false },
        { field: 'postponementCount', before: 0, after: 1 },
      ]),
    );
  });

  it('explains a ledger event through balance changes, and returns undefined for unknown IDs', () => {
    const log = createDemoSeed();
    const e = explainEvent(log, 'demo-evt-07')!;
    expect(e.changes).toEqual(
      expect.arrayContaining([
        { field: 'expenseCents', before: 0, after: 14_500 },
        { field: 'recordedBalanceCents', before: 320_000, after: 305_500 },
      ]),
    );
    expect(explainEvent(log, 'nope')).toBeUndefined();
  });
});
