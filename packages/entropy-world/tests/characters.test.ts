import type { DomainEvent } from '@entropy/contracts';
import { createEngine, createInMemoryEventStore, type Engine, type WorldState } from '@entropy/core';
import { describe, expect, it } from 'vitest';
import {
  NYXARA_THRESHOLD_LINE,
  NYXARA_THRESHOLD_LINE_KEY,
  selectNullCue,
  selectNyxaraCue,
  selectTickCue,
  TICK_DUE_SOON_HORIZON_MS,
  type NyxaraScene,
} from '../src/index';

const T0 = Date.UTC(2026, 11, 1, 9, 0);
const HOUR = 3_600_000;

let seq = 0;
function engineWith(): Engine {
  return createEngine(createInMemoryEventStore());
}
function accepted(engine: Engine, command: Record<string, unknown>): DomainEvent {
  const result = engine.submit({ commandId: `c-${++seq}`, ...command } as Parameters<Engine['submit']>[0]);
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.status}`);
  return result.event;
}
function createTask(engine: Engine, taskId: string, issuedAt: number, dueAt?: number): DomainEvent {
  return accepted(engine, {
    type: 'CreateTask',
    taskId,
    title: taskId,
    importance: 2,
    issuedAt,
    ...(dueAt === undefined ? {} : { dueAt }),
  });
}

describe('selectNyxaraCue', () => {
  const state = engineWith().stateAt(T0);

  it('is neutral when viewing now, curious in a historical view, serious when inspecting a historical event', () => {
    expect(selectNyxaraCue({ state, scene: 'ambient', historicalView: false }).expression).toBe('neutral');
    expect(selectNyxaraCue({ state, scene: 'observatory', historicalView: true }).expression).toBe('curious');
    expect(
      selectNyxaraCue({ state, scene: 'observatory', historicalView: true, inspectingHistoricalEvent: true }).expression,
    ).toBe('serious');
  });

  it('does not treat event inspection outside a historical view as serious', () => {
    expect(
      selectNyxaraCue({ state, scene: 'ambient', historicalView: false, inspectingHistoricalEvent: true }).expression,
    ).toBe('neutral');
  });

  it('offers exactly the approved Threshold line in the Threshold scene only', () => {
    const cue = selectNyxaraCue({ state, scene: 'threshold', historicalView: false });
    expect(cue.thresholdLineAvailable).toBe(true);
    expect(cue.dialogueKey).toBe(NYXARA_THRESHOLD_LINE_KEY);
    expect(cue.dialogueText).toBe(
      'You have arrived at the edge of the Turning. Tell me, wanderer… what have you done with your hours?',
    );
    expect(cue.dialogueText).toBe(NYXARA_THRESHOLD_LINE);
    for (const scene of ['observatory', 'ambient'] satisfies NyxaraScene[]) {
      const other = selectNyxaraCue({ state, scene, historicalView: false });
      expect(other).toMatchObject({ thresholdLineAvailable: false, dialogueKey: null, dialogueText: null });
    }
  });
});

describe('selectTickCue', () => {
  it('is idle with no active tasks or none due within the horizon', () => {
    const engine = engineWith();
    expect(selectTickCue({ state: engine.stateAt(T0) }).persistentState).toBe('idle');
    createTask(engine, 'no-due', T0);
    createTask(engine, 'later', T0, T0 + TICK_DUE_SOON_HORIZON_MS + 1);
    expect(selectTickCue({ state: engine.stateAt(T0) }).persistentState).toBe('idle');
  });

  it('documents a 24-hour default horizon', () => {
    expect(TICK_DUE_SOON_HORIZON_MS).toBe(24 * HOUR);
  });

  it('is alert for an active task due within the horizon, boundaries included', () => {
    const atEdge = engineWith();
    createTask(atEdge, 'edge', T0, T0 + TICK_DUE_SOON_HORIZON_MS);
    expect(selectTickCue({ state: atEdge.stateAt(T0) }).persistentState).toBe('alert');

    const dueNow = engineWith();
    createTask(dueNow, 'now', T0, T0);
    const state = dueNow.stateAt(T0);
    expect(state.tasks[0]?.overdue).toBe(false);
    expect(selectTickCue({ state }).persistentState).toBe('alert');
  });

  it('uses an explicit horizon and rejects an invalid one', () => {
    const engine = engineWith();
    createTask(engine, 'soon', T0, T0 + 2 * HOUR);
    const state = engine.stateAt(T0);
    expect(selectTickCue({ state, dueSoonHorizonMs: HOUR }).persistentState).toBe('idle');
    expect(selectTickCue({ state, dueSoonHorizonMs: 2 * HOUR }).persistentState).toBe('alert');
    expect(() => selectTickCue({ state, dueSoonHorizonMs: -1 })).toThrow(RangeError);
    expect(() => selectTickCue({ state, dueSoonHorizonMs: Number.NaN })).toThrow(RangeError);
  });

  it('is concerned when any active task is overdue, ahead of alert', () => {
    const engine = engineWith();
    createTask(engine, 'past', T0, T0 + HOUR);
    createTask(engine, 'soon', T0, T0 + 5 * HOUR);
    expect(selectTickCue({ state: engine.stateAt(T0 + 2 * HOUR) }).persistentState).toBe('concerned');
  });

  it('mandatory: completing Task A while Task B stays overdue acknowledges without hiding concern', () => {
    const engine = engineWith();
    createTask(engine, 'task-b', T0, T0 + HOUR);
    createTask(engine, 'task-a', T0);
    const completed = accepted(engine, { type: 'CompleteTask', taskId: 'task-a', issuedAt: T0 + 2 * HOUR });
    const state = engine.stateAt(T0 + 2 * HOUR);
    expect(state.tasks.find((t) => t.id === 'task-a')?.status).toBe('completed');
    expect(selectTickCue({ state, newlyAcceptedEvent: completed })).toEqual({
      persistentState: 'concerned',
      transientReaction: 'acknowledged',
    });
    expect(selectTickCue({ state })).toEqual({ persistentState: 'concerned', transientReaction: 'none' });
  });

  it('acknowledges a completion with no other overdue task and keeps the persistent state idle', () => {
    const engine = engineWith();
    createTask(engine, 'only', T0);
    const completed = accepted(engine, { type: 'CompleteTask', taskId: 'only', issuedAt: T0 + HOUR });
    expect(selectTickCue({ state: engine.stateAt(T0 + HOUR), newlyAcceptedEvent: completed })).toEqual({
      persistentState: 'idle',
      transientReaction: 'acknowledged',
    });
  });

  it('does not acknowledge in a state before the completion', () => {
    const engine = engineWith();
    createTask(engine, 'done', T0);
    const completed = accepted(engine, { type: 'CompleteTask', taskId: 'done', issuedAt: T0 + HOUR });
    expect(selectTickCue({ state: engine.stateAt(T0), newlyAcceptedEvent: completed }).transientReaction).toBe('none');
  });

  it('does not acknowledge other event types', () => {
    const engine = engineWith();
    const created = createTask(engine, 'a', T0);
    createTask(engine, 'b', T0);
    const released = accepted(engine, { type: 'ReleaseTask', taskId: 'b', issuedAt: T0 });
    const state = engine.stateAt(T0);
    expect(selectTickCue({ state, newlyAcceptedEvent: created }).transientReaction).toBe('none');
    expect(selectTickCue({ state, newlyAcceptedEvent: released }).transientReaction).toBe('none');
  });

  it('a duplicate or rejected completion carries no new event, so no acknowledgement', () => {
    const engine = engineWith();
    createTask(engine, 'done', T0);
    const command = { type: 'CompleteTask', taskId: 'done', commandId: 'complete-1', issuedAt: T0 } as const;
    expect(engine.submit(command).status).toBe('accepted');
    const duplicate = engine.submit(command);
    expect(duplicate.status).toBe('duplicate');
    const rejected = engine.submit({ ...command, commandId: 'complete-2' });
    expect(rejected.status).toBe('rejected');
    expect('event' in rejected).toBe(false);
    // Callers pass `newlyAcceptedEvent` only for `accepted`; without it there is no reaction.
    expect(selectTickCue({ state: engine.stateAt(T0) }).transientReaction).toBe('none');
  });
});

describe('selectNullCue', () => {
  const state = engineWith().stateAt(T0);

  it('stays faint without an explicit resolver', () => {
    expect(selectNullCue({ state })).toEqual({ presence: 'faint' });
  });

  it('uses an explicitly supplied resolver', () => {
    expect(selectNullCue({ state, resolvePresence: () => 'defined' })).toEqual({ presence: 'defined' });
  });
});

describe('determinism', () => {
  it('returns equal cues for equal inputs and does not modify them', () => {
    const engine = engineWith();
    createTask(engine, 'overdue', T0, T0 + HOUR);
    const completed = createTask(engine, 'x', T0);
    const state: WorldState = engine.stateAt(T0 + 2 * HOUR);
    const snapshot = JSON.stringify(state);
    const eventSnapshot = JSON.stringify(completed);

    for (let i = 0; i < 3; i += 1) {
      expect(selectNyxaraCue({ state, scene: 'threshold', historicalView: true })).toEqual(
        selectNyxaraCue({ state, scene: 'threshold', historicalView: true }),
      );
      expect(selectTickCue({ state, newlyAcceptedEvent: completed })).toEqual(
        selectTickCue({ state, newlyAcceptedEvent: completed }),
      );
      expect(selectNullCue({ state })).toEqual(selectNullCue({ state }));
    }
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(JSON.stringify(completed)).toBe(eventSnapshot);
  });
});
