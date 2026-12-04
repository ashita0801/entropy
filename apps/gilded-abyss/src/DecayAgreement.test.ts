/**
 * Do the two realms agree about the Decay? (Owner's addendum: "make this a test, not assume it is a bug".)
 *
 * Finding: the Decay is realm-scoped by design (packages/entropy-core/src/decay.ts). Clockspire counts
 * overdue and postponed tasks; Gilded Abyss counts leaking contracts and being over budget. Both count
 * billed tasks past due. So Clockspire can show neglect while Gilded Abyss shows none, and that is
 * correct as long as both read the same moment and agree on the one signal they share.
 */
import { decayOf, DEMO_NOW, project, resetDecayDemo, resetDemo, type Decay, type Engine } from '@entropy/core';
import { describe, expect, it } from 'vitest';

const DAY = 86_400_000;
const CLOCKSPIRE_KINDS = ['overdue-task', 'postponed-task', 'overdue-bill'];
const GILDED_KINDS = ['leaking-subscription', 'overdue-bill', 'over-budget'];
const stateAt = (engine: Engine, days: number) =>
  days <= 0 ? engine.stateAt(DEMO_NOW + days * DAY) : project(engine.history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + days * DAY }).at;
const shared = (d: Decay) => d.signals.find((s) => s.kind === 'overdue-bill') ?? null;

const worlds: Array<[string, () => Engine]> = [
  ['demo', resetDemo],
  ['decay demo', resetDecayDemo],
  [
    'demo with a postponed task',
    () => {
      const engine = resetDemo();
      engine.submit({ type: 'PostponeTask', commandId: 'agree-p1', issuedAt: DEMO_NOW, taskId: 'demo-task-architecture' });
      return engine;
    },
  ],
];

describe('Decay agrees across the realms', () => {
  for (const [name, make] of worlds) {
    it(`${name}: same moment, same shared signal, each realm only its own kinds`, () => {
      const engine = make();
      for (const days of [-3, 0, 2, 5, 8, 12.5, 20]) {
        const state = stateAt(engine, days);
        const spire = decayOf(state, 'clockspire');
        const abyss = decayOf(state, 'gilded-abyss');
        expect(abyss.asOf).toBe(spire.asOf);
        expect(shared(abyss)).toEqual(shared(spire));
        for (const s of spire.signals) expect(CLOCKSPIRE_KINDS).toContain(s.kind);
        for (const s of abyss.signals) expect(GILDED_KINDS).toContain(s.kind);
        // Reading decay twice gives the same answer (no hidden state between realms).
        expect(decayOf(state, 'clockspire')).toEqual(spire);
        expect(decayOf(state, 'gilded-abyss')).toEqual(abyss);
      }
    });
  }

  it('the reported case: overdue and postponed tasks in Clockspire, "nothing neglected" in Gilded Abyss, is by design', () => {
    const engine = resetDemo();
    engine.submit({ type: 'PostponeTask', commandId: 'agree-p2', issuedAt: DEMO_NOW, taskId: 'demo-task-architecture' });
    const state = engine.stateAt(DEMO_NOW);
    const spire = decayOf(state, 'clockspire');
    const abyss = decayOf(state, 'gilded-abyss');
    expect(spire.signals.map((s) => s.kind).sort()).toEqual(['overdue-task', 'postponed-task']);
    // The overdue "Pay Cloud Server Invoice" is a task with no bill attached, so it is not a money signal.
    expect(state.tasks.find((t) => t.id === 'demo-task-cloud-invoice')?.bill).toBeUndefined();
    expect(abyss.level).toBe(0);
    expect(abyss.signals).toEqual([]);
  });
});
