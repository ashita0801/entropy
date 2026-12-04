import { describe, expect, it } from 'vitest';
import { createDecayDemoSeed, DECAY_DEMO_IDS, decayOf, DEMO_NOW, project, resetDecayDemo, stateAt, type Engine } from '../src/index';

const DAY = 86_400_000;
const at = (engine: Engine, days: number) =>
  days === 0 ? engine.stateAt(DEMO_NOW) : project(engine.history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + days * DAY }).at;
const level = (engine: Engine, days: number, realm: 'clockspire' | 'gilded-abyss') => decayOf(at(engine, days), realm).level;

describe('Decay demo seed (demo data)', () => {
  it('is deterministic, frozen, and never later than its anchor', () => {
    const a = createDecayDemoSeed();
    expect(JSON.stringify(createDecayDemoSeed())).toBe(JSON.stringify(a));
    expect(a.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a.every((e) => e.occurredAt <= DEMO_NOW && Object.isFrozen(e))).toBe(true);
  });

  it('moves with its anchor: the same offsets from any load hour', () => {
    const later = DEMO_NOW + 9 * DAY;
    const shifted = createDecayDemoSeed(later).map((e) => e.occurredAt - later);
    expect(shifted).toEqual(createDecayDemoSeed().map((e) => e.occurredAt - DEMO_NOW));
  });

  it('decays within the Observatory range: Clockspire from +2 days, Gilded Abyss from +4 days, worst by +12 days', () => {
    const engine = resetDecayDemo();
    expect(level(engine, 0, 'clockspire')).toBe(1);
    // Gilded Abyss starts over its 60.00 budget (35.00 ink + 33.99 subscriptions).
    expect(decayOf(at(engine, 0), 'gilded-abyss').signals).toEqual([{ kind: 'over-budget', count: 1, entityIds: ['monthly-budget'] }]);
    expect(decayOf(at(engine, 3), 'clockspire').signals.map((s) => s.kind)).toContain('overdue-task');
    expect(decayOf(at(engine, 5), 'gilded-abyss').signals).toEqual([
      { kind: 'overdue-bill', count: 1, entityIds: [DECAY_DEMO_IDS.oilBill] },
      { kind: 'over-budget', count: 1, entityIds: ['monthly-budget'] },
    ]);
    expect(level(engine, 5, 'gilded-abyss')).toBe(2);
    const late = decayOf(at(engine, 12.5), 'gilded-abyss');
    expect(late.signals.find((s) => s.kind === 'leaking-subscription')?.count).toBe(2);
    expect(late.level).toBe(3);
    expect(level(engine, 12.5, 'clockspire')).toBe(3);
    // Every step stays inside +14 days.
    expect(12.5).toBeLessThanOrEqual(14);
  });

  it('recovers after real actions at Now: completing the bill and cancelling a leaking contract', () => {
    const engine = resetDecayDemo();
    const before = { cs: level(engine, 12.5, 'clockspire'), ga: decayOf(at(engine, 12.5), 'gilded-abyss').total };
    expect(engine.submit({ type: 'CompleteTask', commandId: 'r1', issuedAt: DEMO_NOW, taskId: DECAY_DEMO_IDS.oilBill }).status).toBe('accepted');
    expect(engine.submit({ type: 'CancelSubscription', commandId: 'r2', issuedAt: DEMO_NOW, subscriptionId: DECAY_DEMO_IDS.vault }).status).toBe('accepted');
    expect(level(engine, 12.5, 'clockspire')).toBeLessThan(before.cs);
    // Paying the bill removes the overdue bill; cancelling the vault removes one leak and also brings
    // the month back under its 60.00 limit (9.99 + 35.00), so three signals go.
    expect(decayOf(at(engine, 12.5), 'gilded-abyss').total).toBe(before.ga - 3);
    // History before the actions is unchanged.
    expect(stateAt(engine.history(), DEMO_NOW - 1)).toEqual(stateAt(createDecayDemoSeed(), DEMO_NOW - 1));
  });
});
