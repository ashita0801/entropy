/**
 * Edge cases through the real engine (`createEngine(...).submit`): input limits, repeated and
 * out-of-order commands, wrong states, chains of undo, and time boundaries. Every expectation comes
 * from the written rules (`decide.ts`, the command schemas, `policy.ts`), not from observed output.
 * Added 2026-12-04 to close gaps found by reviewing the rules one by one; see docs/TEST_PLAN.md.
 */
import { MAX_TIME_MS, type DomainEvent } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import { createEngine, createInMemoryEventStore, type Engine } from '../src/index';

const T0 = Date.UTC(2026, 11, 1, 12); // 1 Dec 2026 12:00 UTC
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** A fresh engine and a helper that gives every command a unique ID and a time (default: T0). */
function world() {
  const engine = createEngine(createInMemoryEventStore());
  let n = 0;
  const submit = (command: Record<string, unknown>, at = T0) => engine.submit({ commandId: `c-${++n}`, issuedAt: at, ...command });
  const accepted = (command: Record<string, unknown>, at = T0): DomainEvent => {
    const result = submit(command, at);
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.status}: ${'reason' in result ? result.reason : ''}`);
    return result.event;
  };
  const task = (id: string, at = T0) => engine.stateAt(at).tasks.find((t) => t.id === id);
  return { engine, submit, accepted, task };
}

const reason = (result: ReturnType<Engine['submit']>) => (result.status === 'rejected' ? result.reason : `(${result.status})`);

describe('input that is not a valid command', () => {
  it('rejects non-objects, unknown types and missing fields without throwing, and appends nothing', () => {
    const { engine } = world();
    for (const input of [null, undefined, 42, 'CreateTask', [], {}, { type: 'NoSuchCommand', commandId: 'x', issuedAt: T0 }]) {
      expect(engine.submit(input).status).toBe('rejected');
    }
    expect(engine.history()).toHaveLength(0);
  });

  it('rejects unknown extra fields (strict objects)', () => {
    const { submit } = world();
    expect(submit({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2, colour: 'red' }).status).toBe('rejected');
  });

  it('enforces ID length: 1 to 100 characters', () => {
    const { submit } = world();
    expect(submit({ type: 'CreateTask', taskId: '', title: 'A', importance: 2 }).status).toBe('rejected');
    expect(submit({ type: 'CreateTask', taskId: 'x'.repeat(100), title: 'A', importance: 2 }).status).toBe('accepted');
    expect(submit({ type: 'CreateTask', taskId: 'y'.repeat(101), title: 'A', importance: 2 }).status).toBe('rejected');
  });

  it('enforces time limits: integer epoch ms from 0 to MAX_TIME_MS', () => {
    const { engine } = world();
    const at = (issuedAt: unknown, id: string) => engine.submit({ type: 'CreateTask', commandId: id, issuedAt, taskId: id, title: 'A', importance: 2 }).status;
    expect(at(-1, 'neg')).toBe('rejected');
    expect(at(1.5, 'frac')).toBe('rejected');
    expect(at(Number.NaN, 'nan')).toBe('rejected');
    expect(at(Number.POSITIVE_INFINITY, 'inf')).toBe('rejected');
    expect(at('2026-12-01', 'str')).toBe('rejected');
    expect(at(0, 'zero')).toBe('accepted');
    expect(at(MAX_TIME_MS + 1, 'over')).toBe('rejected');
    expect(at(MAX_TIME_MS, 'max')).toBe('accepted');
  });

  it('rejects importance outside 1 to 3', () => {
    const { submit } = world();
    for (const importance of [0, 4, 2.5, '2']) expect(submit({ type: 'CreateTask', taskId: `t-${importance}`, title: 'A', importance }).status).toBe('rejected');
  });
});

describe('text fields', () => {
  it('trims titles and labels; whitespace-only is rejected', () => {
    const { accepted, submit } = world();
    expect(accepted({ type: 'CreateTask', taskId: 't', title: '   Buy milk  ', importance: 2 }).payload).toMatchObject({ title: 'Buy milk' });
    expect(submit({ type: 'CreateTask', taskId: 'blank', title: '    ', importance: 2 }).status).toBe('rejected');
    expect(accepted({ type: 'AddExpense', entryId: 'e', amountCents: 100, label: '\tTea\n' }).payload).toMatchObject({ label: 'Tea' });
  });

  it('accepts 120 characters after trimming and rejects 121', () => {
    const { submit } = world();
    expect(submit({ type: 'CreateTask', taskId: 'a', title: `  ${'x'.repeat(120)}  `, importance: 2 }).status).toBe('accepted');
    expect(submit({ type: 'CreateTask', taskId: 'b', title: 'x'.repeat(121), importance: 2 }).status).toBe('rejected');
  });

  it('keeps unusual characters exactly (accents, emoji, markup-like text)', () => {
    const { accepted } = world();
    const title = 'Café ☕ <b>not bold</b> & "quotes"';
    expect(accepted({ type: 'CreateTask', taskId: 't', title, importance: 2 }).payload).toMatchObject({ title });
  });

  it('a rename that differs only by surrounding spaces is the same title, so it is rejected', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'Report', importance: 2 });
    const result = submit({ type: 'RenameTask', taskId: 't', title: '  Report ' });
    expect(result.status).toBe('rejected');
    expect(reason(result)).toContain('already has that title');
  });
});

describe('money amounts', () => {
  it('accepts positive integer cents only', () => {
    const { submit } = world();
    for (const amountCents of [0, -1, 1.5, Number.NaN, '100']) {
      expect(submit({ type: 'AddExpense', entryId: `e-${String(amountCents)}`, amountCents, label: 'X' }).status).toBe('rejected');
      expect(submit({ type: 'AddSubscription', subscriptionId: `s-${String(amountCents)}`, name: 'X', amountCents, cadence: 'monthly' }).status).toBe('rejected');
      expect(submit({ type: 'SetMonthlyBudgetLimit', limitCents: amountCents }).status).toBe('rejected');
    }
    expect(submit({ type: 'AddExpense', entryId: 'one-cent', amountCents: 1, label: 'X' }).status).toBe('accepted');
  });

  it('only monthly cadence exists', () => {
    const { submit } = world();
    expect(submit({ type: 'AddSubscription', subscriptionId: 's', name: 'X', amountCents: 100, cadence: 'weekly' }).status).toBe('rejected');
  });

  it('a bill needs a due date and a positive amount', () => {
    const { submit } = world();
    expect(submit({ type: 'CreateTask', taskId: 'a', title: 'Bill', importance: 2, bill: { amountCents: 500 } }).status).toBe('rejected');
    expect(submit({ type: 'CreateTask', taskId: 'b', title: 'Bill', importance: 2, dueAt: T0 + DAY, bill: { amountCents: 0 } }).status).toBe('rejected');
    expect(submit({ type: 'CreateTask', taskId: 'c', title: 'Bill', importance: 2, dueAt: T0 + DAY, bill: { amountCents: 500 } }).status).toBe('accepted');
  });

  it('an entry ID is shared by income and expense: the same ID cannot be both', () => {
    const { accepted, submit } = world();
    accepted({ type: 'AddIncome', entryId: 'e1', amountCents: 1000, label: 'Pay' });
    expect(submit({ type: 'AddExpense', entryId: 'e1', amountCents: 500, label: 'Food' }).status).toBe('rejected');
  });
});

describe('idempotency and ordering', () => {
  it('the same command ID with a different body is a duplicate: the first event stands and nothing new is applied', () => {
    const { engine } = world();
    const first = engine.submit({ type: 'AddExpense', commandId: 'same', issuedAt: T0, entryId: 'e1', amountCents: 100, label: 'Tea' });
    const second = engine.submit({ type: 'AddExpense', commandId: 'same', issuedAt: T0, entryId: 'e2', amountCents: 99_999, label: 'Other' });
    expect(second.status).toBe('duplicate');
    if (first.status === 'accepted' && second.status === 'duplicate') expect(second.event).toBe(first.event);
    expect(engine.history()).toHaveLength(1);
    expect(engine.stateAt(T0).budget.entries.map((e) => e.id)).toEqual(['e1']);
  });

  it('a retry of an old command after newer events is still a duplicate, not a "too old" rejection', () => {
    const { engine } = world();
    const create = { type: 'CreateTask', commandId: 'create', issuedAt: T0, taskId: 't', title: 'A', importance: 2 };
    engine.submit(create);
    engine.submit({ type: 'AddIncome', commandId: 'later', issuedAt: T0 + DAY, entryId: 'e', amountCents: 100, label: 'X' });
    expect(engine.submit(create).status).toBe('duplicate');
    expect(engine.history()).toHaveLength(2);
  });

  it('a rejected command leaves no trace, so the same command ID can be used again once the cause is fixed', () => {
    const { engine } = world();
    const complete = { type: 'CompleteTask', commandId: 'complete', issuedAt: T0 + HOUR, taskId: 't' };
    expect(engine.submit(complete).status).toBe('rejected');
    engine.submit({ type: 'CreateTask', commandId: 'create', issuedAt: T0, taskId: 't', title: 'A', importance: 2 });
    expect(engine.submit(complete).status).toBe('accepted');
  });

  it('a command dated before the latest event is rejected; the same time as the latest event is allowed', () => {
    const { submit, engine } = world();
    submit({ type: 'CreateTask', taskId: 'a', title: 'A', importance: 2 }, T0 + HOUR);
    expect(submit({ type: 'CreateTask', taskId: 'b', title: 'B', importance: 2 }, T0 + HOUR - 1).status).toBe('rejected');
    expect(submit({ type: 'CreateTask', taskId: 'c', title: 'C', importance: 2 }, T0 + HOUR).status).toBe('accepted');
    expect(engine.history().map((e) => e.entityId)).toEqual(['a', 'c']);
  });

  it('history is frozen: events cannot be changed from outside', () => {
    const { accepted, engine } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2 });
    const [event] = engine.history();
    expect(Object.isFrozen(engine.history())).toBe(true);
    expect(Object.isFrozen(event)).toBe(true);
    expect(Object.isFrozen(event!.payload)).toBe(true);
    expect(() => {
      (event as { occurredAt: number }).occurredAt = 0;
    }).toThrow();
  });
});

describe('task lifecycle in the wrong state', () => {
  it('a closed task (completed or released) refuses every change', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 'done', title: 'Done', importance: 2, dueAt: T0 + DAY });
    accepted({ type: 'CreateTask', taskId: 'gone', title: 'Gone', importance: 2, dueAt: T0 + DAY });
    accepted({ type: 'CompleteTask', taskId: 'done' });
    accepted({ type: 'ReleaseTask', taskId: 'gone' });
    for (const taskId of ['done', 'gone']) {
      for (const command of [
        { type: 'CompleteTask', taskId },
        { type: 'ReleaseTask', taskId },
        { type: 'PostponeTask', taskId },
        { type: 'RescheduleTask', taskId, dueAt: T0 + 3 * DAY },
        { type: 'RenameTask', taskId, title: 'New' },
        { type: 'ChangeTaskPriority', taskId, importance: 3 },
        { type: 'ProtectTask', taskId, consciousChoiceId: `cc-${taskId}` },
        { type: 'StartFocusSession', sessionId: `f-${taskId}`, taskId },
      ]) {
        expect({ taskId, type: command.type, status: submit(command).status }).toEqual({ taskId, type: command.type, status: 'rejected' });
      }
    }
  });

  it('commands on a task that does not exist are rejected', () => {
    const { submit } = world();
    for (const command of [
      { type: 'CompleteTask', taskId: 'ghost' },
      { type: 'PostponeTask', taskId: 'ghost' },
      { type: 'RescheduleTask', taskId: 'ghost', dueAt: T0 + DAY },
      { type: 'RestoreTaskPostponement', taskId: 'ghost', postponementEventId: 'evt-1' },
      { type: 'RenameTask', taskId: 'ghost', title: 'X' },
      { type: 'ChangeTaskPriority', taskId: 'ghost', importance: 3 },
      { type: 'ProtectTask', taskId: 'ghost', consciousChoiceId: 'cc' },
      { type: 'StartFocusSession', sessionId: 'f', taskId: 'ghost' },
    ]) {
      expect({ type: command.type, status: submit(command).status }).toEqual({ type: command.type, status: 'rejected' });
    }
  });

  it('creating a task with an existing ID is rejected, even after the first one is closed', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2 });
    accepted({ type: 'CompleteTask', taskId: 't' });
    expect(submit({ type: 'CreateTask', taskId: 't', title: 'Again', importance: 2 }).status).toBe('rejected');
  });

  it('setting the same importance again is rejected', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2 });
    expect(submit({ type: 'ChangeTaskPriority', taskId: 't', importance: 2 }).status).toBe('rejected');
    expect(submit({ type: 'ChangeTaskPriority', taskId: 't', importance: 3 }).status).toBe('accepted');
  });
});

describe('scheduling edge cases', () => {
  it('a task without a due date cannot be postponed, but can be rescheduled and then postponed', () => {
    const { accepted, submit, task } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'Someday', importance: 1 });
    expect(reason(submit({ type: 'PostponeTask', taskId: 't' }))).toContain('no due date');
    const rescheduled = accepted({ type: 'RescheduleTask', taskId: 't', dueAt: T0 + DAY });
    expect(rescheduled.payload).toEqual({ newDueAt: T0 + DAY });
    expect(submit({ type: 'PostponeTask', taskId: 't' }).status).toBe('accepted');
    expect(task('t')?.dueAt).toBe(T0 + 2 * DAY);
  });

  it('postpone moves a future due date by one day, and an overdue one to one day after now', () => {
    const { accepted } = world();
    accepted({ type: 'CreateTask', taskId: 'future', title: 'F', importance: 2, dueAt: T0 + 5 * HOUR });
    accepted({ type: 'CreateTask', taskId: 'late', title: 'L', importance: 2, dueAt: T0 + HOUR });
    expect(accepted({ type: 'PostponeTask', taskId: 'future' }, T0 + 2 * HOUR).payload).toEqual({ previousDueAt: T0 + 5 * HOUR, newDueAt: T0 + 5 * HOUR + DAY });
    expect(accepted({ type: 'PostponeTask', taskId: 'late' }, T0 + 2 * HOUR).payload).toEqual({ previousDueAt: T0 + HOUR, newDueAt: T0 + 2 * HOUR + DAY });
  });

  it('a task due exactly now counts as due now: postpone starts from now, and it is not yet overdue', () => {
    const { accepted, task } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'Now', importance: 2, dueAt: T0 + HOUR });
    expect(task('t', T0 + HOUR)?.overdue).toBe(false);
    expect(task('t', T0 + HOUR + 1)?.overdue).toBe(true);
    expect(accepted({ type: 'PostponeTask', taskId: 't' }, T0 + HOUR).payload).toEqual({ previousDueAt: T0 + HOUR, newDueAt: T0 + HOUR + DAY });
  });

  it('postponing past the largest representable date is rejected', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'End of time', importance: 2, dueAt: MAX_TIME_MS - HOUR });
    expect(reason(submit({ type: 'PostponeTask', taskId: 't' }))).toContain('beyond the supported time range');
  });

  it('reschedule must be later than now and different from the current due date', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2, dueAt: T0 + DAY });
    expect(submit({ type: 'RescheduleTask', taskId: 't', dueAt: T0 }).status).toBe('rejected');
    expect(submit({ type: 'RescheduleTask', taskId: 't', dueAt: T0 - 1 }).status).toBe('rejected');
    expect(submit({ type: 'RescheduleTask', taskId: 't', dueAt: T0 + DAY }).status).toBe('rejected');
    expect(submit({ type: 'RescheduleTask', taskId: 't', dueAt: T0 + 1 }).status).toBe('accepted');
  });
});

describe('restore (undo a postponement)', () => {
  function postponedTwice() {
    const w = world();
    w.accepted({ type: 'CreateTask', taskId: 't', title: 'Twice', importance: 2, dueAt: T0 + HOUR });
    const p1 = w.accepted({ type: 'PostponeTask', taskId: 't' });
    const p2 = w.accepted({ type: 'PostponeTask', taskId: 't' });
    return { ...w, p1, p2 };
  }
  const restore = (taskId: string, postponementEventId: string) => ({ type: 'RestoreTaskPostponement', taskId, postponementEventId });

  it('undoes postponements newest first, one at a time, back to the original due date', () => {
    const { submit, task, p1, p2 } = postponedTwice();
    expect(task('t')?.dueAt).toBe(T0 + HOUR + 2 * DAY);
    expect(reason(submit(restore('t', p1.id)))).toContain('superseded');
    expect(submit(restore('t', p2.id)).status).toBe('accepted');
    expect(task('t')?.dueAt).toBe(T0 + HOUR + DAY);
    expect(task('t')?.restorablePostponementId).toBe(p1.id);
    expect(submit(restore('t', p1.id)).status).toBe('accepted');
    expect(task('t')).toMatchObject({ dueAt: T0 + HOUR, postponementCount: 0, restorablePostponementId: undefined, scheduleChanges: [] });
  });

  it('the same postponement cannot be restored twice', () => {
    const { submit, p2 } = postponedTwice();
    expect(submit(restore('t', p2.id)).status).toBe('accepted');
    expect(submit(restore('t', p2.id)).status).toBe('rejected');
  });

  it('a reschedule after a postponement supersedes it: the postponement can no longer be restored', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2, dueAt: T0 + HOUR });
    const p = accepted({ type: 'PostponeTask', taskId: 't' });
    accepted({ type: 'RescheduleTask', taskId: 't', dueAt: T0 + 5 * DAY });
    expect(reason(submit(restore('t', p.id)))).toContain('superseded');
  });

  it('a postponement of one task cannot be used to restore another, and a non-postponement event is refused', () => {
    const { accepted, submit } = world();
    const created = accepted({ type: 'CreateTask', taskId: 'a', title: 'A', importance: 2, dueAt: T0 + HOUR });
    accepted({ type: 'CreateTask', taskId: 'b', title: 'B', importance: 2, dueAt: T0 + HOUR });
    const pa = accepted({ type: 'PostponeTask', taskId: 'a' });
    expect(submit(restore('b', pa.id)).status).toBe('rejected');
    expect(submit(restore('a', created.id)).status).toBe('rejected');
    expect(submit(restore('a', 'evt-999')).status).toBe('rejected');
  });

  it('a completed task cannot be restored', () => {
    const { accepted, submit } = world();
    accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2, dueAt: T0 + HOUR });
    const p = accepted({ type: 'PostponeTask', taskId: 't' });
    accepted({ type: 'CompleteTask', taskId: 't' });
    expect(submit(restore('t', p.id)).status).toBe('rejected');
  });
});

describe('focus sessions', () => {
  it('counts only running time: pauses do not count, and an ended session stops counting', () => {
    const { accepted, engine } = world();
    accepted({ type: 'StartFocusSession', sessionId: 'f' }, T0);
    accepted({ type: 'PauseFocusSession', sessionId: 'f' }, T0 + 10 * MIN);
    accepted({ type: 'ResumeFocusSession', sessionId: 'f' }, T0 + 30 * MIN);
    accepted({ type: 'EndFocusSession', sessionId: 'f' }, T0 + 50 * MIN);
    const session = (at: number) => engine.stateAt(at).focus.sessions.find((s) => s.id === 'f');
    expect(session(T0 + 20 * MIN)?.focusedMs).toBe(10 * MIN);
    expect(session(T0 + 40 * MIN)?.focusedMs).toBe(20 * MIN);
    expect(session(T0 + 5 * HOUR)?.focusedMs).toBe(30 * MIN);
    expect(engine.stateAt(T0 + 5 * HOUR).focus.openSessionId).toBeUndefined();
  });

  it('only one session is open at a time; a new one can start after the old one ends', () => {
    const { accepted, submit } = world();
    accepted({ type: 'StartFocusSession', sessionId: 'a' });
    expect(submit({ type: 'StartFocusSession', sessionId: 'b' }).status).toBe('rejected');
    accepted({ type: 'PauseFocusSession', sessionId: 'a' });
    expect(submit({ type: 'StartFocusSession', sessionId: 'b' }).status).toBe('rejected');
    accepted({ type: 'EndFocusSession', sessionId: 'a' });
    expect(submit({ type: 'StartFocusSession', sessionId: 'b' }).status).toBe('accepted');
    expect(submit({ type: 'StartFocusSession', sessionId: 'a' }).status).toBe('rejected');
  });

  it('each transition is allowed only from the right state', () => {
    const { accepted, submit } = world();
    accepted({ type: 'StartFocusSession', sessionId: 'f' });
    expect(submit({ type: 'ResumeFocusSession', sessionId: 'f' }).status).toBe('rejected');
    accepted({ type: 'PauseFocusSession', sessionId: 'f' });
    expect(submit({ type: 'PauseFocusSession', sessionId: 'f' }).status).toBe('rejected');
    accepted({ type: 'EndFocusSession', sessionId: 'f' });
    for (const type of ['PauseFocusSession', 'ResumeFocusSession', 'EndFocusSession']) {
      expect(submit({ type, sessionId: 'f' }).status).toBe('rejected');
      expect(submit({ type, sessionId: 'missing' }).status).toBe('rejected');
    }
  });
});

describe('Conscious Choice', () => {
  function choiceWorld() {
    const w = world();
    for (const id of ['a', 'b', 'c']) w.accepted({ type: 'CreateTask', taskId: id, title: id.toUpperCase(), importance: 2 });
    return w;
  }

  it('a release must name a begun, unfinished choice and a different task than the protected one', () => {
    const { accepted, submit } = choiceWorld();
    expect(submit({ type: 'ReleaseTask', taskId: 'b', consciousChoiceId: 'cc1' }).status).toBe('rejected');
    accepted({ type: 'ProtectTask', taskId: 'a', consciousChoiceId: 'cc1' });
    expect(submit({ type: 'ReleaseTask', taskId: 'a', consciousChoiceId: 'cc1' }).status).toBe('rejected');
    expect(submit({ type: 'ReleaseTask', taskId: 'b', consciousChoiceId: 'cc1' }).status).toBe('accepted');
    expect(submit({ type: 'ReleaseTask', taskId: 'c', consciousChoiceId: 'cc1' }).status).toBe('rejected');
  });

  it('only one choice can be in progress; a choice ID cannot be reused; a sealed task cannot be sealed again', () => {
    const { accepted, submit } = choiceWorld();
    accepted({ type: 'ProtectTask', taskId: 'a', consciousChoiceId: 'cc1' });
    expect(submit({ type: 'ProtectTask', taskId: 'c', consciousChoiceId: 'cc2' }).status).toBe('rejected');
    accepted({ type: 'ReleaseTask', taskId: 'b', consciousChoiceId: 'cc1' });
    expect(submit({ type: 'ProtectTask', taskId: 'c', consciousChoiceId: 'cc1' }).status).toBe('rejected');
    expect(submit({ type: 'ProtectTask', taskId: 'a', consciousChoiceId: 'cc2' }).status).toBe('rejected');
    expect(submit({ type: 'ProtectTask', taskId: 'c', consciousChoiceId: 'cc2' }).status).toBe('accepted');
  });

  it('a protected task can still be completed: the seal is a record of intention, not a lock', () => {
    const { accepted, submit } = choiceWorld();
    accepted({ type: 'ProtectTask', taskId: 'a', consciousChoiceId: 'cc1' });
    expect(submit({ type: 'CompleteTask', taskId: 'a' }).status).toBe('accepted');
  });
});

describe('ledger and subscriptions', () => {
  it('void accepts only an existing income or expense event, once', () => {
    const { accepted, submit } = world();
    const task = accepted({ type: 'CreateTask', taskId: 't', title: 'A', importance: 2 });
    const sub = accepted({ type: 'AddSubscription', subscriptionId: 's', name: 'S', amountCents: 500, cadence: 'monthly' });
    const income = accepted({ type: 'AddIncome', entryId: 'i', amountCents: 1000, label: 'Pay' });
    expect(submit({ type: 'VoidLedgerEntry', targetEventId: task.id }).status).toBe('rejected');
    expect(submit({ type: 'VoidLedgerEntry', targetEventId: sub.id }).status).toBe('rejected');
    expect(submit({ type: 'VoidLedgerEntry', targetEventId: 'evt-404' }).status).toBe('rejected');
    const voided = accepted({ type: 'VoidLedgerEntry', targetEventId: income.id });
    expect(voided.payload).toEqual({ targetEventId: income.id, kind: 'income', amountCents: 1000 });
    expect(submit({ type: 'VoidLedgerEntry', targetEventId: income.id }).status).toBe('rejected');
    expect(submit({ type: 'VoidLedgerEntry', targetEventId: voided.id }).status).toBe('rejected');
  });

  it('a voided entry is still shown before the void and stops counting after it', () => {
    const { accepted, engine } = world();
    const expense = accepted({ type: 'AddExpense', entryId: 'e', amountCents: 2500, label: 'Oops' }, T0);
    accepted({ type: 'VoidLedgerEntry', targetEventId: expense.id }, T0 + HOUR);
    expect(engine.stateAt(T0 + HOUR - 1).budget.recordedBalanceCents).toBe(-2500);
    expect(engine.stateAt(T0 + HOUR).budget.recordedBalanceCents).toBe(0);
    expect(engine.stateAt(T0 + HOUR).budget.entries[0]).toMatchObject({ id: 'e', voided: true });
  });

  it('a subscription can be cancelled once; its ID cannot be reused; an unknown one cannot be cancelled', () => {
    const { accepted, submit } = world();
    accepted({ type: 'AddSubscription', subscriptionId: 's', name: 'S', amountCents: 500, cadence: 'monthly' });
    accepted({ type: 'CancelSubscription', subscriptionId: 's' });
    expect(submit({ type: 'CancelSubscription', subscriptionId: 's' }).status).toBe('rejected');
    expect(submit({ type: 'AddSubscription', subscriptionId: 's', name: 'S again', amountCents: 500, cadence: 'monthly' }).status).toBe('rejected');
    expect(submit({ type: 'CancelSubscription', subscriptionId: 'nope' }).status).toBe('rejected');
  });

  it('setting the same budget limit again is rejected; a change records the previous limit', () => {
    const { accepted, submit } = world();
    expect(accepted({ type: 'SetMonthlyBudgetLimit', limitCents: 50_000 }).payload).toEqual({ limitCents: 50_000 });
    expect(submit({ type: 'SetMonthlyBudgetLimit', limitCents: 50_000 }).status).toBe('rejected');
    expect(accepted({ type: 'SetMonthlyBudgetLimit', limitCents: 60_000 }).payload).toEqual({ limitCents: 60_000, previousLimitCents: 50_000 });
  });
});

describe('viewing another moment (state at a time)', () => {
  it('the past does not show what happened later, and the history itself is unchanged by looking', () => {
    const { accepted, engine } = world();
    accepted({ type: 'CreateTask', taskId: 'early', title: 'Early', importance: 2 }, T0);
    accepted({ type: 'CreateTask', taskId: 'late', title: 'Late', importance: 2 }, T0 + DAY);
    const before = JSON.stringify(engine.history());
    expect(engine.stateAt(T0 - 1).tasks).toHaveLength(0);
    expect(engine.stateAt(T0 + HOUR).tasks.map((t) => t.id)).toEqual(['early']);
    expect(engine.stateAt(T0 + DAY).tasks.map((t) => t.id)).toEqual(['early', 'late']);
    expect(JSON.stringify(engine.history())).toBe(before);
  });

  it('an empty world has empty, zero state at any time', () => {
    const { engine } = world();
    const state = engine.stateAt(T0);
    expect(state.tasks).toEqual([]);
    expect(state.budget.recordedBalanceCents).toBe(0);
    expect(state.budget.subscriptions).toEqual([]);
    expect(state.focus.openSessionId).toBeUndefined();
  });
});
