import { describe, expect, it } from 'vitest';
import { createEngine, createInMemoryEventStore, DEMO_NOW, POSTPONE_POLICY, resetDemo, type Engine } from '../src/index';

const DAY = POSTPONE_POLICY.defaultDelayMs;
const HOUR = 60 * 60 * 1000;
let n = 0;
const id = () => `cmd-${++n}`;

function engineWithTask(dueAt: number | undefined, at = 0): Engine {
  const engine = createEngine(createInMemoryEventStore());
  const created = engine.submit({
    type: 'CreateTask',
    commandId: id(),
    issuedAt: at,
    taskId: 't',
    title: 'Task',
    importance: 2,
    ...(dueAt === undefined ? {} : { dueAt }),
  });
  expect(created.status).toBe('accepted');
  return engine;
}

const task = (engine: Engine, asOf: number) => engine.stateAt(asOf).tasks.find((t) => t.id === 't')!;

describe('PostponeTask (default one day)', () => {
  it('moves a future due date forward by one day and records both dates', () => {
    const engine = engineWithTask(10 * DAY);
    const result = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    expect(result.status).toBe('accepted');
    if (result.status !== 'accepted') return;
    expect(result.event).toMatchObject({ type: 'TaskPostponed', payload: { previousDueAt: 10 * DAY, newDueAt: 11 * DAY } });
    expect(task(engine, DAY)).toMatchObject({ dueAt: 11 * DAY, postponementCount: 1, restorablePostponementId: result.event.id });
  });

  it('uses command time plus one day when the task is overdue or due now', () => {
    for (const issuedAt of [5 * DAY, 7 * DAY]) {
      const engine = engineWithTask(5 * DAY);
      const result = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt, taskId: 't' });
      expect(result.status === 'accepted' && result.event.payload).toEqual({ previousDueAt: 5 * DAY, newDueAt: issuedAt + DAY });
    }
  });

  it('rejects unscheduled, completed and missing tasks without appending', () => {
    const unscheduled = engineWithTask(undefined);
    expect(unscheduled.submit({ type: 'PostponeTask', commandId: id(), issuedAt: 1, taskId: 't' })).toMatchObject({ status: 'rejected' });
    expect(unscheduled.history()).toHaveLength(1);

    const done = engineWithTask(10 * DAY);
    done.submit({ type: 'CompleteTask', commandId: id(), issuedAt: 1, taskId: 't' });
    expect(done.submit({ type: 'PostponeTask', commandId: id(), issuedAt: 2, taskId: 't' })).toMatchObject({ status: 'rejected' });
    expect(done.submit({ type: 'PostponeTask', commandId: id(), issuedAt: 2, taskId: 'missing' })).toMatchObject({ status: 'rejected' });
    expect(done.history()).toHaveLength(2);
  });

  it('treats a retried command ID as a duplicate', () => {
    const engine = engineWithTask(10 * DAY);
    const command = { type: 'PostponeTask', commandId: 'same', issuedAt: 1, taskId: 't' };
    expect(engine.submit(command).status).toBe('accepted');
    expect(engine.submit(command).status).toBe('duplicate');
    expect(task(engine, 1).dueAt).toBe(11 * DAY);
  });

  it('keeps history: the due date before the postponement is still visible at earlier times', () => {
    const engine = engineWithTask(10 * DAY);
    engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: 2 * DAY, taskId: 't' });
    expect(task(engine, DAY).dueAt).toBe(10 * DAY);
    expect(task(engine, 2 * DAY).dueAt).toBe(11 * DAY);
  });
});

describe('RescheduleTask (user-selected date)', () => {
  it('sets a chosen date, including for an unscheduled task', () => {
    const engine = engineWithTask(undefined);
    const result = engine.submit({ type: 'RescheduleTask', commandId: id(), issuedAt: 1, taskId: 't', dueAt: 3 * DAY });
    expect(result.status === 'accepted' && result.event.payload).toEqual({ newDueAt: 3 * DAY });
    expect(task(engine, 1)).toMatchObject({ dueAt: 3 * DAY, postponementCount: 0, restorablePostponementId: undefined });
  });

  it('rejects a date that is not after the command time, and an unchanged date', () => {
    const engine = engineWithTask(10 * DAY);
    expect(engine.submit({ type: 'RescheduleTask', commandId: id(), issuedAt: DAY, taskId: 't', dueAt: DAY })).toMatchObject({ status: 'rejected' });
    expect(engine.submit({ type: 'RescheduleTask', commandId: id(), issuedAt: DAY, taskId: 't', dueAt: 10 * DAY })).toMatchObject({ status: 'rejected' });
  });
});

describe('RestoreTaskPostponement', () => {
  it('returns the task to its due date immediately before the postponement', () => {
    const engine = engineWithTask(10 * DAY);
    const postponed = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    if (postponed.status !== 'accepted') throw new Error('setup');
    const restored = engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: 2 * DAY, taskId: 't', postponementEventId: postponed.event.id });
    expect(restored.status === 'accepted' && restored.event.payload).toEqual({ postponementEventId: postponed.event.id, restoredDueAt: 10 * DAY });
    expect(task(engine, 2 * DAY)).toMatchObject({ dueAt: 10 * DAY, postponementCount: 0, restorablePostponementId: undefined });
  });

  it('undoes stacked postponements one at a time, newest first', () => {
    const engine = engineWithTask(10 * DAY);
    const p1 = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    const p2 = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    if (p1.status !== 'accepted' || p2.status !== 'accepted') throw new Error('setup');
    expect(task(engine, DAY)).toMatchObject({ dueAt: 12 * DAY, postponementCount: 2, restorablePostponementId: p2.event.id });
    expect(engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: p1.event.id })).toMatchObject({ status: 'rejected' });
    engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: p2.event.id });
    expect(task(engine, DAY)).toMatchObject({ dueAt: 11 * DAY, restorablePostponementId: p1.event.id });
    engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: p1.event.id });
    expect(task(engine, DAY)).toMatchObject({ dueAt: 10 * DAY, postponementCount: 0 });
  });

  it('never overwrites a later reschedule', () => {
    const engine = engineWithTask(10 * DAY);
    const postponed = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    if (postponed.status !== 'accepted') throw new Error('setup');
    engine.submit({ type: 'RescheduleTask', commandId: id(), issuedAt: DAY, taskId: 't', dueAt: 20 * DAY });
    const before = engine.history().length;
    const result = engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: postponed.event.id });
    expect(result).toMatchObject({ status: 'rejected', reason: expect.stringContaining('superseded') });
    expect(engine.history()).toHaveLength(before);
    expect(task(engine, DAY).dueAt).toBe(20 * DAY);
  });

  it('rejects a released task, a foreign event and an already-restored postponement', () => {
    const engine = engineWithTask(10 * DAY);
    const postponed = engine.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    if (postponed.status !== 'accepted') throw new Error('setup');
    expect(engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: 'evt-1' })).toMatchObject({ status: 'rejected' });
    engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: postponed.event.id });
    expect(engine.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: postponed.event.id })).toMatchObject({ status: 'rejected' });

    const released = engineWithTask(10 * DAY);
    const p = released.submit({ type: 'PostponeTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    if (p.status !== 'accepted') throw new Error('setup');
    released.submit({ type: 'ReleaseTask', commandId: id(), issuedAt: DAY, taskId: 't' });
    expect(released.submit({ type: 'RestoreTaskPostponement', commandId: id(), issuedAt: DAY, taskId: 't', postponementEventId: p.event.id })).toMatchObject({ status: 'rejected' });
  });
});

describe('bills (Option B metadata)', () => {
  it('records an explicit bill and keeps it out of the ledger', () => {
    const engine = createEngine(createInMemoryEventStore());
    engine.submit({ type: 'CreateTask', commandId: id(), issuedAt: 0, taskId: 't', title: 'Rent', importance: 3, dueAt: DAY, bill: { amountCents: 50_000 } });
    engine.submit({ type: 'CompleteTask', commandId: id(), issuedAt: 1, taskId: 't' });
    const state = engine.stateAt(1);
    expect(state.tasks[0]?.bill).toEqual({ amountCents: 50_000 });
    expect(state.budget.entries).toHaveLength(0);
    expect(state.budget.recordedBalanceCents).toBe(0);
  });

  it('rejects a bill without a due date', () => {
    const engine = createEngine(createInMemoryEventStore());
    expect(engine.submit({ type: 'CreateTask', commandId: id(), issuedAt: 0, taskId: 't', title: 'Rent', importance: 3, bill: { amountCents: 1 } })).toMatchObject({ status: 'rejected' });
  });
});

describe('focus sessions', () => {
  it('derives focused time from start, pause, resume and end events', () => {
    const engine = engineWithTask(10 * DAY);
    engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 0, sessionId: 's', taskId: 't' });
    engine.submit({ type: 'PauseFocusSession', commandId: id(), issuedAt: HOUR, sessionId: 's' });
    engine.submit({ type: 'ResumeFocusSession', commandId: id(), issuedAt: 3 * HOUR, sessionId: 's' });
    expect(engine.stateAt(4 * HOUR).focus).toMatchObject({ openSessionId: 's', sessions: [{ status: 'running', focusedMs: 2 * HOUR }] });
    expect(engine.stateAt(2 * HOUR).focus.sessions[0]).toMatchObject({ status: 'paused', focusedMs: HOUR });
    engine.submit({ type: 'EndFocusSession', commandId: id(), issuedAt: 5 * HOUR, sessionId: 's' });
    expect(engine.stateAt(9 * HOUR).focus).toMatchObject({ openSessionId: undefined, sessions: [{ status: 'ended', focusedMs: 3 * HOUR, endedAt: 5 * HOUR }] });
  });

  it('rejects invalid transitions and a second open session', () => {
    const engine = engineWithTask(10 * DAY);
    expect(engine.submit({ type: 'PauseFocusSession', commandId: id(), issuedAt: 0, sessionId: 's' })).toMatchObject({ status: 'rejected' });
    engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 0, sessionId: 's' });
    expect(engine.submit({ type: 'ResumeFocusSession', commandId: id(), issuedAt: 0, sessionId: 's' })).toMatchObject({ status: 'rejected' });
    expect(engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 0, sessionId: 's2' })).toMatchObject({ status: 'rejected' });
    engine.submit({ type: 'EndFocusSession', commandId: id(), issuedAt: 1, sessionId: 's' });
    expect(engine.submit({ type: 'EndFocusSession', commandId: id(), issuedAt: 1, sessionId: 's' })).toMatchObject({ status: 'rejected' });
    expect(engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 1, sessionId: 's' })).toMatchObject({ status: 'rejected' });
    expect(engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 1, sessionId: 's2', taskId: 'missing' })).toMatchObject({ status: 'rejected' });
    expect(engine.submit({ type: 'StartFocusSession', commandId: id(), issuedAt: 1, sessionId: 's2' }).status).toBe('accepted');
  });
});

describe('demo seed compatibility', () => {
  it('reconstructs the unchanged seed with the new task fields at their defaults', () => {
    const state = resetDemo().stateAt(DEMO_NOW);
    expect(state.tasks.every((t) => t.postponementCount === 0 && t.bill === undefined && t.scheduleChanges.length === 0)).toBe(true);
    expect(state.focus).toEqual({ sessions: [], openSessionId: undefined });
  });
});
