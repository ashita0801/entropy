/**
 * Engine invariants I1 to I7 and P-1, P-2 (canonical numbering in docs/INVARIANTS.md).
 *
 * Every property runs random but valid command sequences through the real command path
 * (`createEngine(...).submit`: schema, `decide` and the append-only store), not hand-built
 * events. Reproducible: fixed seed `INVARIANT_SEED` (default 20261202); run count
 * `INVARIANT_RUNS` (default 100). On failure fast-check prints the seed and a shrunk case.
 */
import { EventSchema, type Command, type DomainEvent } from '@entropy/contracts';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  monthlyBudget,
  POSTPONE_POLICY,
  previewCancellation,
  PRICE_IN_TIME_POLICY,
  project,
  stateAt,
  SUBSCRIPTION_LEAK_POLICY,
  type WorldState,
} from '../src/index';
import { build, probes, stepsArb } from './invariantSteps';

// Read without Node types: this package is pure and its type check has no `process`.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.INVARIANT_SEED ?? 20261202);
const RUNS = Number(env.INVARIANT_RUNS ?? 100);
const params = { seed: SEED, numRuns: RUNS };
const DAY = 86_400_000;
const snapshot = (log: readonly DomainEvent[]) => JSON.stringify(log);

/** State with list order and engine-assigned event IDs removed, for order-independence checks. */
function canonical(state: WorldState): string {
  return JSON.stringify(state, (key, value: unknown) => {
    if (key === 'eventId' || key === 'eventCount') return undefined;
    if (Array.isArray(value) && value.every((v) => v && typeof v === 'object' && 'id' in v)) {
      return [...(value as { id: string }[])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
    return value;
  });
}

describe('Generator coverage (guards against vacuous invariants)', () => {
  it('generated runs produce every event type in the contract', () => {
    const seen = new Set<string>();
    for (const steps of fc.sample(fc.array(stepsArb, { minLength: 3, maxLength: 3 }).map((parts) => parts.flat()), { seed: SEED, numRuns: 400 })) {
      for (const event of build(steps).engine.history()) seen.add(event.type);
    }
    const all = EventSchema.options.map((option) => option.shape.type.value);
    expect(all.filter((type) => !seen.has(type))).toEqual([]);
  });
});

describe('I1 Same input gives the same state', () => {
  it('two engines fed the same commands record the same log and the same state at every time', () => {
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const a = build(steps);
        const b = build(steps);
        expect(snapshot(b.engine.history())).toBe(snapshot(a.engine.history()));
        for (const t of probes(a)) expect(b.engine.stateAt(t)).toEqual(a.engine.stateAt(t));
      }),
      params,
    );
  });
});

describe('I2 Replay never changes the log', () => {
  it('reading state at any time, any number of times, leaves every event unchanged and frozen', () => {
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const { engine, ...rest } = build(steps);
        const log = engine.history();
        const before = snapshot(log);
        for (const t of probes({ ...rest })) {
          stateAt(log, t);
          engine.stateAt(t);
        }
        expect(snapshot(engine.history())).toBe(before);
        expect(engine.history()).toBe(log);
        expect(Object.isFrozen(log) && log.every((e) => Object.isFrozen(e) && Object.isFrozen(e.payload))).toBe(true);
      }),
      params,
    );
  });
});

describe('I3 Rewind reconstructs the same state', () => {
  it('state at T from the full log equals state at T from only the events up to T, and a rewind round trip returns the same values', () => {
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const built = build(steps);
        const log = built.engine.history();
        const times = probes(built);
        for (const t of times) {
          expect(stateAt(log, t)).toEqual(stateAt(log.filter((e) => e.occurredAt <= t), t));
        }
        // Rewind to an earlier time, then forward again: the later state is exactly as before.
        const later = stateAt(log, built.end);
        for (const t of times) stateAt(log, t);
        expect(stateAt(log, built.end)).toEqual(later);
      }),
      params,
    );
  });
});

describe('I4 Simulation never appends events', () => {
  it('projecting any future window, and previewing any cancellation, leaves the log length and content unchanged', () => {
    fc.assert(
      fc.property(stepsArb, fc.integer({ min: 0, max: 60 }), (steps, aheadDays) => {
        const { engine, end } = build(steps);
        const log = engine.history();
        const before = snapshot(log);
        const projection = project(log, { fromAsOf: end, toAsOf: end + aheadDays * DAY });
        expect(projection.hypothetical).toBe(true);
        for (const sub of projection.from.budget.subscriptions) {
          previewCancellation(log, sub.id, { fromAsOf: end, toAsOf: end + aheadDays * DAY });
        }
        expect(engine.history()).toHaveLength(log.length);
        expect(snapshot(engine.history())).toBe(before);
        // The projection's recorded part is the factual state, not a new history.
        expect(projection.from).toEqual(stateAt(log, end));
      }),
      params,
    );
  });
});

describe('I5 A rule change never rewrites history', () => {
  it('the versioned policies are frozen, and a later budget-limit change leaves every earlier state unchanged', () => {
    for (const policy of [SUBSCRIPTION_LEAK_POLICY, POSTPONE_POLICY, PRICE_IN_TIME_POLICY]) {
      expect(Object.isFrozen(policy)).toBe(true);
      expect(typeof policy.id).toBe('string');
      expect(Number.isInteger(policy.version)).toBe(true);
    }
    fc.assert(
      fc.property(stepsArb, fc.integer({ min: 1, max: 5_000_000 }), (steps, limitCents) => {
        const built = build(steps);
        const earlier = probes(built).filter((t) => t <= built.end);
        const before = earlier.map((t) => built.engine.stateAt(t));
        const changeAt = built.end + DAY;
        built.engine.submit({ type: 'SetMonthlyBudgetLimit', commandId: 'rule-change', issuedAt: changeAt, limitCents });
        earlier.forEach((t, i) => {
          expect(built.engine.stateAt(t)).toEqual(before[i]);
          expect(monthlyBudget(built.engine.stateAt(t))).toEqual(monthlyBudget(before[i]!));
        });
      }),
      params,
    );
  });
});

/** A creation on a brand-new entity: independent of every other one in the batch. */
const creationArb = fc.record({
  kind: fc.constantFrom('task' as const, 'income' as const, 'expense' as const, 'sub' as const),
  cents: fc.integer({ min: 100, max: 90_000 }),
  dueDays: fc.integer({ min: 0, max: 10 }),
});

function creationCommand(c: { kind: 'task' | 'income' | 'expense' | 'sub'; cents: number; dueDays: number }, i: number, at: number): Command {
  const base = { commandId: `batch-${i}`, issuedAt: at };
  if (c.kind === 'task') return { ...base, type: 'CreateTask', taskId: `batch-task-${i}`, title: `Batch ${i}`, importance: 2, dueAt: at + c.dueDays * DAY };
  if (c.kind === 'sub') return { ...base, type: 'AddSubscription', subscriptionId: `batch-sub-${i}`, name: `Batch ${i}`, amountCents: c.cents, cadence: 'monthly' };
  return { ...base, type: c.kind === 'income' ? 'AddIncome' : 'AddExpense', entryId: `batch-entry-${i}`, amountCents: c.cents, label: `Batch ${i}` };
}

describe('I6 Independent events can be reordered', () => {
  it('commands on different entities at the same instant give the same state in either storage order', () => {
    const batchArb = fc
      .array(creationArb, { minLength: 2, maxLength: 6 })
      .chain((batch) => fc.tuple(fc.constant(batch), fc.shuffledSubarray(batch.map((_, i) => i), { minLength: batch.length, maxLength: batch.length })));
    fc.assert(
      fc.property(stepsArb, batchArb, (prefix, [batch, order]) => {
        const a = build(prefix);
        const b = build(prefix);
        const at = a.end + 3_600_000;
        const commands = batch.map((c, i) => creationCommand(c, i, at));
        for (const command of commands) expect(a.engine.submit(command).status).toBe('accepted');
        for (const i of order) expect(b.engine.submit(commands[i]!).status).toBe('accepted');
        for (const t of [at, at + 35 * DAY]) expect(canonical(b.engine.stateAt(t))).toBe(canonical(a.engine.stateAt(t)));
      }),
      params,
    );
  });
});

describe('P-1 Events after T do not change state at T (prefix)', () => {
  it('appending more commands later never changes any earlier state', () => {
    fc.assert(
      fc.property(stepsArb, stepsArb, (first, more) => {
        const short = build(first);
        const long = build([...first, ...more.map((s) => ({ ...s, gapHours: s.gapHours + 1 }))]);
        for (const t of probes(short).filter((t) => t < short.end + 3_600_000)) {
          expect(long.engine.stateAt(t)).toEqual(short.engine.stateAt(t));
        }
      }),
      params,
    );
  });
});

describe('P-2 A repeated command is recorded once', () => {
  it('generated runs resubmit earlier commands; no command ID ever produces a second event, and seq stays contiguous', () => {
    fc.assert(
      fc.property(stepsArb, (steps) => {
        // `build` already asserts each duplicate submit appends nothing.
        const log = build(steps).engine.history();
        expect(new Set(log.map((e) => e.commandId)).size).toBe(log.length);
        expect(log.map((e) => e.seq)).toEqual(log.map((_, i) => i));
      }),
      params,
    );
  });
});
