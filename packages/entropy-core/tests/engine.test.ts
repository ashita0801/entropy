import { EventSchema, type Command } from '@entropy/contracts';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, createInMemoryEventStore, sortEvents, stateAt, type Engine } from '../src/index';

const DAY = 86_400_000;

function newEngine(): Engine {
  return createEngine(createInMemoryEventStore());
}

function accepted(engine: Engine, command: Command) {
  const result = engine.submit(command);
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${JSON.stringify(result)}`);
  return result.event;
}

const createTask = (n: number, at: number, extra: Partial<Command> = {}): Command =>
  ({ type: 'CreateTask', commandId: `c-task-${n}`, issuedAt: at, taskId: `task-${n}`, title: `Task ${n}`, importance: 2, ...extra }) as Command;

describe('submit: validation and append-only log (EA-1)', () => {
  it('appends one frozen, schema-valid event per accepted command', () => {
    const engine = newEngine();
    const event = accepted(engine, createTask(1, 1000));
    expect(engine.history()).toHaveLength(1);
    expect(event).toMatchObject({ id: 'evt-1', seq: 0, type: 'TaskCreated', entityId: 'task-1', occurredAt: 1000, commandId: 'c-task-1' });
    expect(EventSchema.safeParse(event).success).toBe(true);
    expect(Object.isFrozen(event)).toBe(true);
    expect(Object.isFrozen(event.payload)).toBe(true);
    expect(Object.isFrozen(engine.history())).toBe(true);
  });

  it('starts an empty world in a fresh store without touching an existing log (E-13)', () => {
    const previous = createInMemoryEventStore();
    const previousEngine = createEngine(previous);
    accepted(previousEngine, createTask(1, 1000));
    const before = previous.all();

    const fresh = createEngine(createInMemoryEventStore());
    expect(fresh.history()).toEqual([]);
    expect(fresh.stateAt(5000)).toMatchObject({ eventCount: 0, tasks: [], budget: { entries: [], subscriptions: [] } });

    accepted(fresh, createTask(2, 2000));
    expect(fresh.history()[0]).toMatchObject({ seq: 0, id: 'evt-1' });
    expect(previous.all()).toBe(before);
    expect(previous.all()).toHaveLength(1);
  });

  it('offers no way to erase or rewrite the log (E-13)', () => {
    const store = createInMemoryEventStore();
    expect(Object.keys(store).sort()).toEqual(['all', 'append']);

    const engine = createEngine(store);
    accepted(engine, createTask(1, 1000));
    const snapshot = store.all();
    accepted(engine, createTask(2, 2000));
    expect(snapshot).toHaveLength(1);
    expect(store.all()).toHaveLength(2);

    const [first] = store.all();
    expect(() => store.append(first!)).toThrow('Append-only log: expected seq 2, got 0.');
    expect(() => store.append({ ...first!, seq: 5 })).toThrow('Append-only log: expected seq 2, got 5.');
    expect(store.all()).toHaveLength(2);
  });

  it.each([
    ['schema-invalid input', { type: 'CreateTask', commandId: 'x', issuedAt: 1, taskId: 't', title: '   ', importance: 2 }],
    ['unknown command type', { type: 'DeleteHistory', commandId: 'x', issuedAt: 1 }],
    ['unknown extra field', { type: 'CompleteTask', commandId: 'x', issuedAt: 1, taskId: 't', force: true }],
    ['non-integer cents', { type: 'AddIncome', commandId: 'x', issuedAt: 1, entryId: 'e', amountCents: 1.5, label: 'Pay' }],
  ])('rejects %s and writes nothing', (_name, input) => {
    const engine = newEngine();
    const result = engine.submit(input);
    expect(result.status).toBe('rejected');
    expect(engine.history()).toHaveLength(0);
  });

  it('rejects rule-breaking commands with a reason and leaves the log unchanged', () => {
    const engine = newEngine();
    accepted(engine, createTask(1, 1000));
    accepted(engine, { type: 'CompleteTask', commandId: 'c2', issuedAt: 2000, taskId: 'task-1' });
    const before = engine.history();

    const cases: Command[] = [
      createTask(1, 3000, { commandId: 'c3' }),
      { type: 'CompleteTask', commandId: 'c4', issuedAt: 3000, taskId: 'task-1' },
      { type: 'ReleaseTask', commandId: 'c5', issuedAt: 3000, taskId: 'task-1' },
      { type: 'ChangeTaskPriority', commandId: 'c6', issuedAt: 3000, taskId: 'missing', importance: 3 },
      { type: 'CancelSubscription', commandId: 'c7', issuedAt: 3000, subscriptionId: 'missing' },
    ];
    for (const command of cases) {
      const result = engine.submit(command);
      expect(result.status, command.commandId).toBe('rejected');
    }
    expect(engine.submit(cases[1]!)).toEqual({ status: 'rejected', reason: 'Task "Task 1" is already completed.' });
    expect(engine.history()).toBe(before);
  });

  it('rejects a command dated before the latest recorded event (E-7)', () => {
    const engine = newEngine();
    accepted(engine, createTask(1, 5000));
    const result = engine.submit(createTask(2, 4999));
    expect(result).toEqual({ status: 'rejected', reason: 'A command cannot be dated before the latest recorded event.' });
    expect(engine.history()).toHaveLength(1);
  });
});

describe('idempotent commands (EA-2)', () => {
  it('returns the original event for a repeated commandId and appends nothing', () => {
    const engine = newEngine();
    const first = accepted(engine, createTask(1, 1000));
    const again = engine.submit(createTask(1, 2000));
    expect(again).toEqual({ status: 'duplicate', event: first });
    expect(engine.history()).toHaveLength(1);
  });
});

describe('replay (EA-3)', () => {
  it('orders by (occurredAt, seq) and leaves the log untouched', () => {
    const engine = newEngine();
    accepted(engine, createTask(1, 1000));
    accepted(engine, createTask(2, 1000));
    accepted(engine, { type: 'ChangeTaskPriority', commandId: 'p', issuedAt: 1000, taskId: 'task-1', importance: 3 });
    const log = engine.history();
    const snapshot = JSON.stringify(log);
    const reversed = [...log].reverse();
    expect(sortEvents(reversed).map((e) => e.seq)).toEqual([0, 1, 2]);
    expect(stateAt(reversed, 1000)).toEqual(stateAt(log, 1000));
    expect(stateAt(log, 1000).tasks.find((t) => t.id === 'task-1')?.importance).toBe(3);
    expect(JSON.stringify(log)).toBe(snapshot);
  });

  const commandSequence = fc.array(
    fc.record({
      kind: fc.constantFrom('task', 'income', 'expense', 'subscription', 'complete', 'cancel'),
      gap: fc.integer({ min: 0, max: 3 * DAY }),
      amount: fc.integer({ min: 1, max: 1_000_000 }),
      target: fc.nat(10),
    }),
    { maxLength: 30 },
  );

  interface Step {
    readonly kind: string;
    readonly gap: number;
    readonly amount: number;
    readonly target: number;
  }

  function build(sequence: readonly Step[]): Engine {
    const engine = newEngine();
    let at = 0;
    sequence.forEach((step, i) => {
      at += step.gap;
      const base = { commandId: `c${i}`, issuedAt: at };
      const commands: Record<string, unknown> = {
        task: { ...base, type: 'CreateTask', taskId: `t${i}`, title: `T${i}`, importance: 1, dueAt: at + DAY },
        income: { ...base, type: 'AddIncome', entryId: `e${i}`, amountCents: step.amount, label: 'In' },
        expense: { ...base, type: 'AddExpense', entryId: `e${i}`, amountCents: step.amount, label: 'Out' },
        subscription: { ...base, type: 'AddSubscription', subscriptionId: `s${i}`, name: 'S', amountCents: step.amount, cadence: 'monthly' },
        complete: { ...base, type: 'CompleteTask', taskId: `t${step.target}` },
        cancel: { ...base, type: 'CancelSubscription', subscriptionId: `s${step.target}` },
      };
      engine.submit(commands[step.kind]);
    });
    return engine;
  }

  it('is deterministic: the same log and time give equal state (I1)', () => {
    fc.assert(
      fc.property(commandSequence, fc.nat(60 * DAY), (sequence, asOf) => {
        const a = build(sequence).history();
        const b = build(sequence).history();
        expect(JSON.stringify(stateAt(a, asOf))).toBe(JSON.stringify(stateAt(b, asOf)));
      }),
    );
  });

  it('depends only on the prefix: events after t do not change state at t (I2)', () => {
    fc.assert(
      fc.property(commandSequence, fc.nat(60 * DAY), (sequence, asOf) => {
        const log = build(sequence).history();
        const prefix = log.filter((e) => e.occurredAt <= asOf);
        expect(stateAt(log, asOf)).toEqual(stateAt(prefix, asOf));
      }),
    );
  });
});

describe('domain state (EA-4)', () => {
  it('tracks the task lifecycle and overdue status at a supplied time', () => {
    const engine = newEngine();
    accepted(engine, createTask(1, 0, { dueAt: 2 * DAY } as Partial<Command>));
    accepted(engine, createTask(2, 0));
    accepted(engine, { type: 'ReleaseTask', commandId: 'r', issuedAt: DAY, taskId: 'task-2' });

    const early = engine.stateAt(DAY);
    expect(early.tasks.map((t) => [t.id, t.status, t.overdue])).toEqual([
      ['task-1', 'active', false],
      ['task-2', 'released', false],
    ]);
    expect(engine.stateAt(3 * DAY).tasks[0]?.overdue).toBe(true);
    accepted(engine, { type: 'CompleteTask', commandId: 'done', issuedAt: 4 * DAY, taskId: 'task-1' });
    expect(engine.stateAt(5 * DAY).tasks[0]).toMatchObject({ status: 'completed', overdue: false, closedAt: 4 * DAY });
    expect(engine.stateAt(3 * DAY).tasks[0]).toMatchObject({ status: 'active', overdue: true });
  });

  it('totals recorded income and expenses and keeps subscriptions as commitments (D-03)', () => {
    const engine = newEngine();
    accepted(engine, { type: 'AddIncome', commandId: 'i', issuedAt: 1, entryId: 'e1', amountCents: 250_000, label: 'Salary' });
    accepted(engine, { type: 'AddExpense', commandId: 'x', issuedAt: 2, entryId: 'e2', amountCents: 4_550, label: 'Groceries' });
    accepted(engine, { type: 'AddSubscription', commandId: 's', issuedAt: 3, subscriptionId: 's1', name: 'Music', amountCents: 999, cadence: 'monthly' });
    accepted(engine, { type: 'AddSubscription', commandId: 's2', issuedAt: 4, subscriptionId: 's2', name: 'Cloud', amountCents: 299, cadence: 'monthly' });
    expect(engine.stateAt(4).budget).toMatchObject({
      incomeCents: 250_000,
      expenseCents: 4_550,
      recordedBalanceCents: 245_450,
      activeMonthlyCents: 1_298,
    });

    accepted(engine, { type: 'CancelSubscription', commandId: 'cx', issuedAt: 5, subscriptionId: 's1' });
    const after = engine.stateAt(5).budget;
    expect(after.activeMonthlyCents).toBe(299);
    expect(after.recordedBalanceCents).toBe(245_450);
    expect(after.subscriptions.find((s) => s.id === 's1')).toMatchObject({ status: 'cancelled', cancelledAt: 5 });
    expect(engine.submit({ type: 'CancelSubscription', commandId: 'cx2', issuedAt: 6, subscriptionId: 's1' })).toEqual({
      status: 'rejected',
      reason: 'Subscription "Music" is already cancelled.',
    });
  });
});
