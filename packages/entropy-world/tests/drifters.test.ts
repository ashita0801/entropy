import { DEMO_NOW, resetDemo, type Engine } from '@entropy/core';
import { describe, expect, it } from 'vitest';
import { drifterActionCommand, selectDrifters, type DrifterCue } from '../src/index';

const DAY = 24 * 60 * 60 * 1000;
const ARCH = 'demo-task-architecture';
const NOTES = 'demo-task-semester-notes';
let n = 0;
const cid = () => `drifter-cmd-${++n}`;

/** Demo world with two postponed tasks, so mapping by position would be detectably wrong. */
function demoWithDrifters(): Engine {
  const engine = resetDemo();
  for (const taskId of [NOTES, ARCH]) {
    expect(engine.submit({ type: 'PostponeTask', commandId: cid(), issuedAt: DEMO_NOW, taskId }).status).toBe('accepted');
  }
  return engine;
}
const drifter = (engine: Engine, taskId: string): DrifterCue =>
  selectDrifters(engine.stateAt(DEMO_NOW)).find((d) => d.taskId === taskId)!;

describe('Tier 0 task-to-Drifter mapping proof', () => {
  it('1-2: only postponed active tasks become Drifters, each bound to its taskId', () => {
    const drifters = selectDrifters(resetDemo().stateAt(DEMO_NOW));
    expect(drifters).toEqual([]);
    const engine = demoWithDrifters();
    const ids = selectDrifters(engine.stateAt(DEMO_NOW)).map((d) => d.taskId);
    expect(ids.sort()).toEqual([ARCH, NOTES].sort());
    expect(drifter(engine, ARCH)).toMatchObject({ title: 'Submit Systems Architecture Draft', postponementCount: 1, actions: ['restore', 'reschedule', 'release'] });
  });

  it('3: an action on one Drifter targets exactly that task', () => {
    const engine = demoWithDrifters();
    const target = drifter(engine, ARCH);
    const built = drifterActionCommand(target, 'release', { commandId: cid(), issuedAt: DEMO_NOW });
    if (!built.ok) throw new Error(built.reason);
    expect(built.command).toMatchObject({ type: 'ReleaseTask', taskId: ARCH });
    expect(engine.submit(built.command).status).toBe('accepted');
    const state = engine.stateAt(DEMO_NOW);
    expect(state.tasks.find((t) => t.id === ARCH)?.status).toBe('released');
    expect(state.tasks.find((t) => t.id === NOTES)?.status).toBe('active');
    expect(selectDrifters(state).map((d) => d.taskId)).toEqual([NOTES]);
  });

  it('4: catching, or building a command without submitting it, changes nothing', () => {
    const engine = demoWithDrifters();
    const before = JSON.stringify(engine.history());
    const caught = drifter(engine, NOTES);
    drifterActionCommand(caught, 'restore', { commandId: cid(), issuedAt: DEMO_NOW });
    drifterActionCommand(caught, 'reschedule', { commandId: cid(), issuedAt: DEMO_NOW });
    expect(JSON.stringify(engine.history())).toBe(before);
  });

  it('5a: Restore returns the task to the due date before its postponement', () => {
    const engine = demoWithDrifters();
    const built = drifterActionCommand(drifter(engine, ARCH), 'restore', { commandId: cid(), issuedAt: DEMO_NOW });
    if (!built.ok) throw new Error(built.reason);
    expect(engine.submit(built.command).status).toBe('accepted');
    const task = engine.stateAt(DEMO_NOW).tasks.find((t) => t.id === ARCH)!;
    expect(task).toMatchObject({ dueAt: DEMO_NOW + DAY, postponementCount: 0 });
    expect(engine.stateAt(DEMO_NOW).tasks.find((t) => t.id === NOTES)?.dueAt).toBe(DEMO_NOW + 5 * DAY);
  });

  it('5b: Reschedule requires a user-selected date and applies it to the target only', () => {
    const engine = demoWithDrifters();
    const target = drifter(engine, NOTES);
    expect(drifterActionCommand(target, 'reschedule', { commandId: cid(), issuedAt: DEMO_NOW }).ok).toBe(false);
    const built = drifterActionCommand(target, 'reschedule', { commandId: cid(), issuedAt: DEMO_NOW, dueAt: DEMO_NOW + 9 * DAY });
    if (!built.ok) throw new Error(built.reason);
    expect(engine.submit(built.command).status).toBe('accepted');
    const after = drifter(engine, NOTES);
    expect(after).toMatchObject({ dueAt: DEMO_NOW + 9 * DAY, restorablePostponementId: undefined, actions: ['reschedule', 'release'] });
    expect(drifterActionCommand(after, 'restore', { commandId: cid(), issuedAt: DEMO_NOW }).ok).toBe(false);
  });
});
