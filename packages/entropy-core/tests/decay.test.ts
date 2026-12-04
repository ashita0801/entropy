import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decayLevel, decayOf, DEMO_NOW, ghostDiff, project, resetDemo, stateAt } from '../src/index';
import { build, probes, stepsArb } from './invariantSteps';

const DAY = 86_400_000;

describe('the Decay', () => {
  it('maps signal counts to levels 0 to 4', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(decayLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('on the demo: Clockspire decays from the overdue invoice and grows when tasks are postponed or time passes', () => {
    const engine = resetDemo();
    const now = decayOf(engine.stateAt(DEMO_NOW), 'clockspire');
    expect(now.signals).toEqual([{ kind: 'overdue-task', count: 1, entityIds: ['demo-task-cloud-invoice'] }]);
    expect(now.level).toBe(1);
    // Two weeks on, every task with a date is overdue (projection: no new events).
    const later = decayOf(project(engine.history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + 14 * DAY }).at, 'clockspire');
    expect(later.total).toBeGreaterThan(now.total);
    engine.submit({ type: 'PostponeTask', commandId: 'p1', issuedAt: DEMO_NOW, taskId: 'demo-task-architecture' });
    expect(decayOf(engine.stateAt(DEMO_NOW), 'clockspire').signals.find((s) => s.kind === 'postponed-task')?.count).toBe(1);
  });

  it('on the demo: Gilded Abyss decays once the contracts leak, and recovers when one is cancelled', () => {
    const engine = resetDemo();
    expect(decayOf(engine.stateAt(DEMO_NOW), 'gilded-abyss').level).toBe(0);
    const at = Date.UTC(2026, 11, 28, 13);
    expect(decayOf(engine.stateAt(at), 'gilded-abyss').signals).toEqual([
      { kind: 'leaking-subscription', count: 2, entityIds: ['demo-subscription-aetherstream', 'demo-subscription-dev-sandbox'] },
    ]);
    engine.submit({ type: 'CancelSubscription', commandId: 'c1', issuedAt: DEMO_NOW, subscriptionId: 'demo-subscription-aetherstream' });
    expect(decayOf(engine.stateAt(at), 'gilded-abyss').total).toBe(1);
  });

  it('reading decay and the ghost diff never appends or changes recorded state (I3, I4)', () => {
    fc.assert(
      fc.property(stepsArb, fc.integer({ min: -7, max: 14 }), (steps, offsetDays) => {
        const built = build(steps);
        const log = built.engine.history();
        const before = JSON.stringify(log);
        const states = probes(built).map((t) => stateAt(log, t));
        const viewAt = Math.max(0, built.end + offsetDays * DAY);
        ghostDiff(log, built.end, viewAt);
        for (const realm of ['clockspire', 'gilded-abyss'] as const) decayOf(stateAt(log, viewAt), realm);
        expect(JSON.stringify(log)).toBe(before);
        expect(probes(built).map((t) => stateAt(log, t))).toEqual(states);
      }),
      { seed: 20261202, numRuns: 60 },
    );
  });
});

describe('ghost diff', () => {
  it('lists projected changes in the future and labels them projected', () => {
    const log = resetDemo().history();
    const diff = ghostDiff(log, DEMO_NOW, Date.UTC(2026, 11, 28, 13));
    expect(diff.direction).toBe('projected');
    expect(diff.changes.filter((c) => c.kind === 'subscription-becomes-leak').map((c) => c.subject)).toEqual(['AetherStream Ultra', 'Unused Dev Sandbox']);
    expect(diff.changes.some((c) => c.kind === 'task-becomes-overdue')).toBe(true);
    expect(diff.changes.find((c) => c.kind === 'charges' && c.subject === 'AetherStream Ultra')).toMatchObject({ count: 1, cents: 1_800 });
  });

  it('in the past lists what was recorded later, and is empty at now', () => {
    const log = resetDemo().history();
    const diff = ghostDiff(log, DEMO_NOW, DEMO_NOW - 5 * DAY);
    expect(diff.direction).toBe('later');
    expect(diff.changes.some((c) => c.kind === 'subscription-added')).toBe(true);
    expect(ghostDiff(log, DEMO_NOW, DEMO_NOW)).toEqual({ direction: 'none', changes: [] });
  });
});
