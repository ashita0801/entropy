/**
 * Generator for the invariant tests: random user actions turned into valid commands against the
 * engine's current state, submitted through the real engine. Not a test file itself.
 */
import type { Command } from '@entropy/contracts';
import fc from 'fast-check';
import { expect } from 'vitest';
import { createEngine, createInMemoryEventStore, type Engine } from '../src/index';

const DAY = 86_400_000;
export const START = Date.UTC(2026, 10, 1, 9);

/** One generated action. `i` picks an existing entity by index (modulo the count). */
export type Op =
  | { k: 'task'; importance: 1 | 2 | 3; dueDays: number | null; bill: number | null }
  | { k: 'postpone' | 'complete' | 'release' | 'rename' | 'protect' | 'restore' | 'choiceRelease'; i: number }
  | { k: 'priority'; i: number; importance: 1 | 2 | 3 }
  | { k: 'reschedule'; i: number; days: number }
  | { k: 'income' | 'expense'; cents: number }
  | { k: 'void'; i: number }
  | { k: 'sub'; cents: number }
  | { k: 'cancel'; i: number }
  | { k: 'limit'; cents: number }
  | { k: 'focus' | 'pause' | 'resume' | 'end'; i: number }
  | { k: 'duplicate'; i: number };

const cents = fc.integer({ min: 1, max: 250_000 });
const index = fc.nat({ max: 50 });
const taskOp = fc.record({
  k: fc.constant('task' as const),
  importance: fc.constantFrom(1 as const, 2 as const, 3 as const),
  dueDays: fc.option(fc.integer({ min: -3, max: 20 })),
  bill: fc.option(cents),
});
export const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: taskOp },
  { weight: 3, arbitrary: fc.record({ k: fc.constantFrom('postpone' as const, 'complete' as const, 'release' as const, 'rename' as const, 'protect' as const, 'restore' as const, 'choiceRelease' as const), i: index }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('priority' as const), i: index, importance: fc.constantFrom(1 as const, 2 as const, 3 as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('reschedule' as const), i: index, days: fc.integer({ min: 1, max: 30 }) }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constantFrom('income' as const, 'expense' as const), cents }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('void' as const), i: index }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('sub' as const), cents: fc.integer({ min: 100, max: 150_000 }) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('cancel' as const), i: index }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('limit' as const), cents }) },
  { weight: 4, arbitrary: fc.record({ k: fc.constantFrom('focus' as const, 'pause' as const, 'resume' as const, 'end' as const), i: index }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('duplicate' as const), i: index }) },
);

export type Steps = { op: Op; gapHours: number }[];
/** Actions with the hours since the previous one (0 means the same instant). */
export const stepsArb: fc.Arbitrary<Steps> = fc.array(
  fc.record({ op: opArb, gapHours: fc.integer({ min: 0, max: 72 }) }),
  { minLength: 1, maxLength: 40 },
);

const pick = <T>(list: readonly T[], i: number): T | undefined => (list.length === 0 ? undefined : list[i % list.length]);

/** One action as a command against the current state, or undefined when it has no target. */
export function toCommand(engine: Engine, op: Op, at: number, n: number, sent: readonly Command[]): Command | undefined {
  const base = { commandId: `cmd-${n}`, issuedAt: at };
  const state = engine.stateAt(at);
  const active = state.tasks.filter((t) => t.status === 'active');
  const target = 'i' in op ? pick(active, op.i) : undefined;
  switch (op.k) {
    case 'task': {
      const due = op.dueDays === null ? undefined : at + op.dueDays * DAY;
      const dueAt = due !== undefined && due >= 0 ? due : undefined;
      return {
        ...base, type: 'CreateTask', taskId: `task-${n}`, title: `Task ${n}`, importance: op.importance,
        ...(dueAt === undefined ? {} : { dueAt }),
        ...(dueAt !== undefined && op.bill !== null ? { bill: { amountCents: op.bill } } : {}),
      };
    }
    case 'postpone':
      return target && { ...base, type: 'PostponeTask', taskId: target.id };
    case 'complete':
      return target && { ...base, type: 'CompleteTask', taskId: target.id };
    case 'release':
      return target && { ...base, type: 'ReleaseTask', taskId: target.id };
    case 'rename':
      return target && { ...base, type: 'RenameTask', taskId: target.id, title: `Renamed ${n}` };
    case 'protect':
      return target && { ...base, type: 'ProtectTask', taskId: target.id, consciousChoiceId: `choice-${n}` };
    case 'reschedule':
      return target && { ...base, type: 'RescheduleTask', taskId: target.id, dueAt: at + op.days * DAY };
    case 'priority':
      return target && { ...base, type: 'ChangeTaskPriority', taskId: target.id, importance: op.importance };
    case 'restore': {
      // Undo the latest postponement of a task that has one (otherwise any task: a rejection case).
      const postponed = active.find((t) => t.restorablePostponementId !== undefined) ?? target;
      const eventId = postponed?.restorablePostponementId ?? 'evt-none';
      return postponed && { ...base, type: 'RestoreTaskPostponement', taskId: postponed.id, postponementEventId: eventId };
    }
    case 'choiceRelease': {
      // Completes an open Conscious Choice with a different task, when one is open.
      const open = state.consciousChoices.find((c) => !c.complete);
      const other = active.find((t) => t.id !== open?.protectedTaskId);
      return open && other && { ...base, type: 'ReleaseTask', taskId: other.id, consciousChoiceId: open.id };
    }
    case 'income':
      return { ...base, type: 'AddIncome', entryId: `entry-${n}`, amountCents: op.cents, label: `Entry ${n}` };
    case 'expense':
      return { ...base, type: 'AddExpense', entryId: `entry-${n}`, amountCents: op.cents, label: `Entry ${n}` };
    case 'void': {
      const entry = pick(state.budget.entries, op.i);
      return entry && { ...base, type: 'VoidLedgerEntry', targetEventId: entry.eventId };
    }
    case 'sub':
      return { ...base, type: 'AddSubscription', subscriptionId: `sub-${n}`, name: `Sub ${n}`, amountCents: op.cents, cadence: 'monthly' };
    case 'cancel': {
      const sub = pick(state.budget.subscriptions, op.i);
      return sub && { ...base, type: 'CancelSubscription', subscriptionId: sub.id };
    }
    case 'limit':
      return { ...base, type: 'SetMonthlyBudgetLimit', limitCents: op.cents };
    case 'focus':
      return { ...base, type: 'StartFocusSession', sessionId: `session-${n}`, ...(target ? { taskId: target.id } : {}) };
    case 'pause':
    case 'resume':
    case 'end': {
      // Mostly the open session (so pause then resume really happens); sometimes any, to cover rejections.
      const open = state.focus.sessions.find((s) => s.id === state.focus.openSessionId);
      const session = open && op.i % 4 !== 0 ? open : pick(state.focus.sessions, op.i);
      const type = op.k === 'pause' ? 'PauseFocusSession' : op.k === 'resume' ? 'ResumeFocusSession' : 'EndFocusSession';
      return session && { ...base, type, sessionId: session.id };
    }
    case 'duplicate':
      // The same command again (same command ID): must return the original event, append nothing.
      return pick(sent, op.i);
  }
}

export interface Built {
  readonly engine: Engine;
  /** Issue time of every submitted command. */
  readonly times: readonly number[];
  readonly end: number;
  readonly accepted: number;
}

/** Runs the steps through a fresh real engine. Each submit appends one event if accepted, else none. */
export function build(steps: Steps): Built {
  const engine = createEngine(createInMemoryEventStore());
  const sent: Command[] = [];
  const times: number[] = [];
  let at = START;
  let accepted = 0;
  steps.forEach(({ op, gapHours }, n) => {
    at += gapHours * 3_600_000;
    const command = toCommand(engine, op, at, n, sent);
    if (!command) return;
    const before = engine.history().length;
    const result = engine.submit(command);
    expect(engine.history().length - before).toBe(result.status === 'accepted' ? 1 : 0);
    if (result.status === 'accepted') accepted += 1;
    if (op.k !== 'duplicate') sent.push(command);
    times.push(at);
  });
  return { engine, times, end: at, accepted };
}

/** Times to observe: before anything, each command time, half an hour later, and 40 days after the end. */
export const probes = ({ times, end }: Pick<Built, 'times' | 'end'>): number[] => [
  START - 1,
  ...times,
  ...times.map((t) => t + 1_800_000),
  end + 40 * DAY,
];
