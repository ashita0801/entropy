/**
 * Correctness properties 1 to 6 of the Kiro spec `.kiro/specs/correctness/` (design.md, section
 * "Correctness properties"). Property 7 needs the real IndexedDB repository and lives in
 * `packages/entropy-persistence/tests/correctness.test.ts`.
 *
 * Every property runs through the real engine (`createEngine(...).submit`: schema, `decide`, the
 * append-only store). Expected values are computed independently from the raw event log, not by
 * calling the code under test. Reproducible: seed `INVARIANT_SEED` (default 20261202), run count
 * `INVARIANT_RUNS` (default 100). On failure fast-check prints the seed and the shrunk example.
 */
import type { Command, DomainEvent } from '@entropy/contracts';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  createEngine,
  createInMemoryEventStore,
  createDecayDemoSeed,
  createShowcaseSeed,
  decayOf,
  demoAnchor,
  DEMO_NOW,
  diffReplays,
  DEFAULT_POLICY_SET,
  monthlyBudget,
  POLICY_FIELD_LIMITS,
  replayUnderPolicy,
  resetDecayDemo,
  resetShowcaseDemo,
  SHOWCASE_EVENT_COUNT,
  type Engine,
  type PolicySet,
} from '../src/index';
import { build, probes, stepsArb } from './invariantSteps';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.INVARIANT_SEED ?? 20261202);
const RUNS = Number(env.INVARIANT_RUNS ?? 100);
const params = { seed: SEED, numRuns: RUNS };
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Number of commands in the Decay Demo seed (`decayDemo.ts`, decay-cmd-01 to 09). */
const DECAY_DEMO_COMMAND_COUNT = 9;
/** 1,000.00, the leak cost ceiling of `SUBSCRIPTION_LEAK_POLICY` v1 (inclusive). */
const LEAK_MAX_CENTS = 100_000;
const snapshot = (log: readonly DomainEvent[]) => JSON.stringify(log);

// ---------- Independent oracles, computed from the raw log only ----------

const upTo = (log: readonly DomainEvent[], t: number) => log.filter((e) => e.occurredAt <= t);

/** IDs of income/expense events voided at or before `t`. */
function voidedIds(log: readonly DomainEvent[], t: number): Set<string> {
  return new Set(upTo(log, t).flatMap((e) => (e.type === 'LedgerEntryVoided' ? [e.payload.targetEventId] : [])));
}

/** Monthly amounts of subscriptions added and not cancelled at or before `t`. */
function activeSubscriptionCents(log: readonly DomainEvent[], t: number): number {
  const seen = upTo(log, t);
  const cancelled = new Set(seen.filter((e) => e.type === 'SubscriptionCancelled').map((e) => e.entityId));
  return seen.reduce((sum, e) => (e.type === 'SubscriptionAdded' && !cancelled.has(e.entityId) ? sum + e.payload.amountCents : sum), 0);
}

/** First instant of the UTC calendar month containing `t`. */
function utcMonthStart(t: number): number {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/** One UTC calendar month after `t`, the day clamped to the target month's last day. */
function oneCalendarMonthAfter(t: number): number {
  const d = new Date(t);
  const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0);
  const m = (d.getUTCMonth() + 1) % 12;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}

/** A second engine holding the same events, so a command can be tried without touching the first. */
function copyOf(engine: Engine): Engine {
  const store = createInMemoryEventStore();
  for (const event of engine.history()) store.append(event);
  return createEngine(store);
}

// ---------- Property 1 ----------

describe('Property 1 (validates R1.1, R1.2, R1.3): demo seeds load at any time', () => {
  it('Property 1 (validates R1.1, R1.2, R1.3): for any load time, every Main and Decay demo seed command is accepted, and the same anchor gives identical events', () => {
    // Load times from 1970 to 2100, minute precision, plus a second time in the same hour.
    const loadTime = fc.integer({ min: 0, max: Date.UTC(2100, 0, 1) });
    fc.assert(
      fc.property(loadTime, fc.integer({ min: 0, max: HOUR - 1 }), (now, jitter) => {
        const anchor = demoAnchor(now);
        // R1.1: the reset functions throw on any rejected command; the length proves one event per command.
        expect(resetShowcaseDemo(anchor).history()).toHaveLength(SHOWCASE_EVENT_COUNT);
        expect(resetDecayDemo(anchor).history()).toHaveLength(DECAY_DEMO_COMMAND_COUNT);
        // R1.2: the same anchor, from another moment in the same hour, gives identical events.
        const sameHour = Math.floor(now / HOUR) * HOUR + jitter;
        expect(demoAnchor(sameHour)).toBe(anchor);
        expect(snapshot(createShowcaseSeed(demoAnchor(sameHour)))).toBe(snapshot(createShowcaseSeed(anchor)));
        expect(snapshot(createDecayDemoSeed(demoAnchor(sameHour)))).toBe(snapshot(createDecayDemoSeed(anchor)));
        // R1.3: the anchor is the load hour, never before DEMO_NOW, and no seeded event is after it.
        expect(anchor).toBe(Math.max(DEMO_NOW, Math.floor(now / HOUR) * HOUR));
        for (const event of [...createShowcaseSeed(anchor), ...createDecayDemoSeed(anchor)]) expect(event.occurredAt).toBeLessThanOrEqual(anchor);
      }),
      params,
    );
  });
});

// ---------- Property 2 ----------

describe('Property 2 (validates R2.1, R2.2): budget total', () => {
  it("Property 2 (validates R2.1, R2.2): for any history, the budget total equals this calendar month's recorded non-voided expenses plus active monthly subscriptions", () => {
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const built = build(steps);
        const log = built.engine.history();
        for (const t of probes(built)) {
          const voided = voidedIds(log, t);
          const start = utcMonthStart(t);
          const expenses = upTo(log, t)
            .filter((e) => e.type === 'ExpenseAdded' && e.occurredAt >= start && !voided.has(e.id))
            .reduce((sum, e) => sum + (e.type === 'ExpenseAdded' ? e.payload.amountCents : 0), 0);
          const budget = monthlyBudget(built.engine.stateAt(t));
          expect(budget.committedCents).toBe(expenses + activeSubscriptionCents(log, t));
          // R2.2: over exactly when a limit exists and the total exceeds it.
          // Latest limit in log order (occurredAt, then seq).
          const limitEvent = [...upTo(log, t)]
            .sort((a, b) => a.occurredAt - b.occurredAt || a.seq - b.seq)
            .flatMap((e) => (e.type === 'MonthlyBudgetLimitSet' ? [e.payload.limitCents] : []))
            .at(-1);
          expect(budget.over).toBe(limitEvent !== undefined && expenses + activeSubscriptionCents(log, t) > limitEvent);
        }
      }),
      params,
    );
  });
});

// ---------- Property 3 ----------

/** A subscription placed near the leak boundaries: cost around 1,000.00, probed around one calendar month. */
const boundarySubArb = fc.record({
  cents: fc.oneof(fc.constantFrom(LEAK_MAX_CENTS - 1, LEAK_MAX_CENTS, LEAK_MAX_CENTS + 1), fc.integer({ min: 1, max: 300_000 })),
  addedAfterHours: fc.integer({ min: 1, max: 24 * 400 }),
  cancelAfterDays: fc.option(fc.integer({ min: 0, max: 60 })),
});

describe('Property 3 (validates R3.1, R3.2): leak classification', () => {
  it('Property 3 (validates R3.1, R3.2): a subscription is a leak exactly when it is active, costs 1,000.00 or less a month, and is at least one calendar month old', () => {
    const seen = { leak: 0, notLeak: 0 };
    fc.assert(
      fc.property(stepsArb, boundarySubArb, (steps, extra) => {
        const built = build(steps);
        const engine = built.engine;
        const addedAt = built.end + extra.addedAfterHours * HOUR;
        const id = 'sub-boundary';
        expect(engine.submit({ type: 'AddSubscription', commandId: 'p3-add', issuedAt: addedAt, subscriptionId: id, name: 'Boundary', amountCents: extra.cents, cadence: 'monthly' } satisfies Command).status).toBe('accepted');
        if (extra.cancelAfterDays !== null) {
          const cancelAt = addedAt + extra.cancelAfterDays * DAY;
          expect(engine.submit({ type: 'CancelSubscription', commandId: 'p3-cancel', issuedAt: cancelAt, subscriptionId: id } satisfies Command).status).toBe('accepted');
        }
        const log = engine.history();
        const due = oneCalendarMonthAfter(addedAt);
        const times = [...probes(built), addedAt, addedAt + DAY, due - 1, due, due + 1, due + 30 * DAY];
        for (const t of times) {
          const cancelled = new Set(upTo(log, t).filter((e) => e.type === 'SubscriptionCancelled').map((e) => e.entityId));
          for (const sub of engine.stateAt(t).budget.subscriptions) {
            const added = log.find((e) => e.type === 'SubscriptionAdded' && e.entityId === sub.id)!;
            const cents = added.type === 'SubscriptionAdded' ? added.payload.amountCents : NaN;
            const expected = !cancelled.has(sub.id) && cents <= LEAK_MAX_CENTS && t >= oneCalendarMonthAfter(added.occurredAt);
            expect({ id: sub.id, t, isLeak: sub.isLeak }).toEqual({ id: sub.id, t, isLeak: expected });
            seen[expected ? 'leak' : 'notLeak'] += 1;
          }
        }
      }),
      params,
    );
    // Coverage guard: both outcomes were really checked.
    expect(seen.leak > 0 && seen.notLeak > 0).toBe(true);
  });
});

// ---------- Property 4 ----------

describe('Property 4 (validates R4.1, R4.2, R4.3): voided entries', () => {
  it('Property 4 (validates R4.1, R4.2, R4.3): a voided entry never counts toward the balance or the budget, and it stays in the history', () => {
    let voidsChecked = 0;
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const built = build(steps);
        const log = built.engine.history();
        for (const t of probes(built)) {
          const voided = voidedIds(log, t);
          const ledger = upTo(log, t).filter((e) => e.type === 'IncomeAdded' || e.type === 'ExpenseAdded');
          const signed = (e: DomainEvent) => (e.type === 'IncomeAdded' ? e.payload.amountCents : e.type === 'ExpenseAdded' ? -e.payload.amountCents : 0);
          const balance = ledger.filter((e) => !voided.has(e.id)).reduce((sum, e) => sum + signed(e), 0);
          const state = built.engine.stateAt(t);
          // R4.1: the recorded balance leaves out every voided entry.
          expect(state.budget.recordedBalanceCents).toBe(balance);
          // R4.2: the monthly budget leaves out every voided expense.
          const start = utcMonthStart(t);
          const monthExpenses = ledger.filter((e) => e.type === 'ExpenseAdded' && e.occurredAt >= start && !voided.has(e.id)).reduce((sum, e) => sum - signed(e), 0);
          expect(monthlyBudget(state).recordedExpenseCents).toBe(monthExpenses);
          // R4.3: every voided entry is still in the history and still listed, marked voided.
          for (const id of voided) {
            expect(log.some((e) => e.id === id && (e.type === 'IncomeAdded' || e.type === 'ExpenseAdded'))).toBe(true);
            expect(state.budget.entries.find((entry) => entry.eventId === id)?.voided).toBe(true);
            voidsChecked += 1;
          }
          expect(state.budget.entries).toHaveLength(ledger.length);
        }
      }),
      params,
    );
    // Coverage guard: voided entries were really generated.
    expect(voidsChecked).toBeGreaterThan(0);
  });
});

// ---------- Property 5 ----------

/**
 * Every genuinely resolving command (complete, cancel, void) that the state at `at` allows.
 * Restore is not here: it is an undo, not a fix (owner decision 2026-12-04, DEC-36); Property 5b covers it.
 */
function resolvingCommands(engine: Engine, at: number): Command[] {
  const state = engine.stateAt(at);
  const base = (n: string) => ({ commandId: `p5-${n}`, issuedAt: at });
  const active = state.tasks.filter((t) => t.status === 'active');
  return [
    ...active.map((t): Command => ({ ...base(`complete-${t.id}`), type: 'CompleteTask', taskId: t.id })),
    ...state.budget.subscriptions.filter((s) => s.status === 'active').map((s): Command => ({ ...base(`cancel-${s.id}`), type: 'CancelSubscription', subscriptionId: s.id })),
    ...state.budget.entries.filter((e) => !e.voided).map((e): Command => ({ ...base(`void-${e.eventId}`), type: 'VoidLedgerEntry', targetEventId: e.eventId })),
  ];
}

/**
 * Directed fragment so Property 5 reaches restorations: a task (billed or not) created after the
 * random history, postponed some hours later, possibly after its due time had already passed.
 */
const postponedTaskArb = fc.record({
  billed: fc.boolean(),
  dueAfterHours: fc.integer({ min: 1, max: 72 }),
  postponeAfterHours: fc.integer({ min: 0, max: 96 }),
});

describe('Property 5a (validates R5.1, R5.2): Decay level', () => {
  it('Property 5a (validates R5.1, R5.2): the Decay level stays between 0 and 4, and a genuine resolution (complete, cancel, void) never raises it', () => {
    const accepted = new Map<string, number>();
    fc.assert(
      fc.property(stepsArb, fc.array(postponedTaskArb, { maxLength: 3 }), fc.integer({ min: 0, max: 30 * 24 }), (steps, extras, laterHours) => {
        const built = build(steps);
        let end = built.end;
        extras.forEach((x, k) => {
          const createdAt = end + HOUR;
          const taskId = `p5-task-${k}`;
          built.engine.submit({ type: 'CreateTask', commandId: `p5-create-${k}`, issuedAt: createdAt, taskId, title: `Directed ${k}`, importance: 2, dueAt: createdAt + x.dueAfterHours * HOUR, ...(x.billed ? { bill: { amountCents: 1_000 } } : {}) } satisfies Command);
          end = createdAt + x.postponeAfterHours * HOUR;
          built.engine.submit({ type: 'PostponeTask', commandId: `p5-postpone-${k}`, issuedAt: end, taskId } satisfies Command);
        });
        const at = end + laterHours * HOUR;
        for (const t of [...probes(built), at]) {
          for (const realm of ['clockspire', 'gilded-abyss'] as const) {
            const level = decayOf(built.engine.stateAt(t), realm).level;
            expect(Number.isInteger(level) && level >= 0 && level <= 4).toBe(true);
          }
        }
        for (const command of resolvingCommands(built.engine, at)) {
          const trial = copyOf(built.engine);
          const before = trial.stateAt(at);
          const result = trial.submit(command);
          if (result.status !== 'accepted') continue;
          accepted.set(command.type, (accepted.get(command.type) ?? 0) + 1);
          const after = trial.stateAt(at);
          for (const realm of ['clockspire', 'gilded-abyss'] as const) {
            const from = decayOf(before, realm).level;
            const to = decayOf(after, realm).level;
            expect({ command, realm, from, to, raised: to > from }).toEqual({ command, realm, from, to, raised: false });
          }
        }
      }),
      params,
    );
    // Coverage guard: every kind of resolving command was really tried.
    expect([...accepted.keys()].sort()).toEqual(['CancelSubscription', 'CompleteTask', 'VoidLedgerEntry']);
  });
});

// ---------- Property 5b ----------

/**
 * A task created after the random history, postponed one to three times with nothing else touching
 * it, then its latest postponement restored. The original due date may still be ahead at the
 * restore, or already passed (the case Property 5 first found, seed 20261202).
 */
const undoArb = fc.record({
  billed: fc.boolean(),
  dueAfterHours: fc.integer({ min: 1, max: 72 }),
  postponeGapsHours: fc.array(fc.integer({ min: 0, max: 48 }), { minLength: 1, maxLength: 3 }),
  restoreAfterHours: fc.integer({ min: 0, max: 96 }),
  laterHours: fc.array(fc.integer({ min: 0, max: 30 * 24 }), { maxLength: 3 }),
});

describe('Property 5b (validates R5.3): Restore is an exact undo', () => {
  it("Property 5b (validates R5.3): after a restore, the task's derived state and both realms' Decay equal those of the same history without that postponement", () => {
    const seen = { originalAhead: 0, originalPassed: 0 };
    fc.assert(
      fc.property(stepsArb, undoArb, (steps, x) => {
        // Two engines from the same random history (build is deterministic for the same steps).
        const withUndo = build(steps);
        const without = build(steps).engine;
        const taskId = 'p5b-task';
        const createdAt = withUndo.end + HOUR;
        const dueAt = createdAt + x.dueAfterHours * HOUR;
        const create = { type: 'CreateTask', commandId: 'p5b-create', issuedAt: createdAt, taskId, title: 'Undo probe', importance: 2, dueAt, ...(x.billed ? { bill: { amountCents: 1_000 } } : {}) } satisfies Command;
        expect(withUndo.engine.submit(create).status).toBe('accepted');
        expect(without.submit(create).status).toBe('accepted');
        // Postponements: all in the undo history, all but the last in the comparison history.
        let t = createdAt;
        let last: DomainEvent | undefined;
        let dueBeforeLast = dueAt;
        x.postponeGapsHours.forEach((gap, k) => {
          t += gap * HOUR;
          const postpone = { type: 'PostponeTask', commandId: `p5b-postpone-${k}`, issuedAt: t, taskId } satisfies Command;
          const result = withUndo.engine.submit(postpone);
          if (result.status !== 'accepted') throw new Error(`postpone ${k} ${result.status}`);
          if (k === x.postponeGapsHours.length - 1) {
            last = result.event;
            dueBeforeLast = result.event.type === 'TaskPostponed' ? result.event.payload.previousDueAt : NaN;
          } else expect(without.submit(postpone).status).toBe('accepted');
        });
        const restoreAt = t + x.restoreAfterHours * HOUR;
        const restore = withUndo.engine.submit({ type: 'RestoreTaskPostponement', commandId: 'p5b-restore', issuedAt: restoreAt, taskId, postponementEventId: last!.id } satisfies Command);
        expect(restore.status).toBe('accepted');
        seen[dueBeforeLast > restoreAt ? 'originalAhead' : 'originalPassed'] += 1;
        // Compare at the restore and later, including either side of the restored due date.
        const times = [restoreAt, restoreAt + 1, dueBeforeLast - 1, dueBeforeLast, dueBeforeLast + 1, ...x.laterHours.map((h) => restoreAt + h * HOUR)].filter((at) => at >= restoreAt);
        for (const at of times) {
          const a = withUndo.engine.stateAt(at);
          const b = without.stateAt(at);
          expect({ at, task: a.tasks.find((task) => task.id === taskId) }).toEqual({ at, task: b.tasks.find((task) => task.id === taskId) });
          for (const realm of ['clockspire', 'gilded-abyss'] as const) {
            expect({ at, realm, decay: decayOf(a, realm) }).toEqual({ at, realm, decay: decayOf(b, realm) });
          }
        }
        // The history keeps both records: exact undo is about derived state, not deleting events.
        const log = withUndo.engine.history();
        expect(log.some((e) => e.id === last!.id)).toBe(true);
        expect(log.some((e) => e.type === 'TaskPostponementRestored' && e.entityId === taskId)).toBe(true);
      }),
      params,
    );
    // Coverage guard: both the original-date-ahead and the original-date-passed cases were checked.
    expect(seen.originalAhead > 0 && seen.originalPassed > 0).toBe(true);
  });
});

// ---------- Property 6 ----------

const policyArb: fc.Arbitrary<PolicySet> = fc.record({
  leak: fc.record({
    maxMonthlyCostCents: fc.integer(POLICY_FIELD_LIMITS.maxMonthlyCostCents),
    reviewAfterCalendarMonths: fc.integer(POLICY_FIELD_LIMITS.reviewAfterCalendarMonths),
  }),
  priceInTime: fc.record({
    hourlyValueCents: fc.integer(POLICY_FIELD_LIMITS.hourlyValueCents),
    lateFeeCents: fc.integer(POLICY_FIELD_LIMITS.lateFeeCents),
  }),
});

describe('Property 6 (validates R6.1, R6.2): policy replay is read-only', () => {
  it('Property 6 (validates R6.1, R6.2): policy replay never writes an event to the history', () => {
    fc.assert(
      fc.property(stepsArb, policyArb, (steps, policy) => {
        const built = build(steps);
        const engine = built.engine;
        const log = engine.history();
        const before = snapshot(log);
        for (const t of probes(built)) {
          diffReplays(replayUnderPolicy(log, t, DEFAULT_POLICY_SET), replayUnderPolicy(log, t, policy));
        }
        // R6.1: same array, same bytes, same length.
        expect(engine.history()).toBe(log);
        expect(snapshot(engine.history())).toBe(before);
        // R6.2: the next accepted command takes the next seq, so nothing was appended in between.
        const next = engine.submit({ type: 'AddIncome', commandId: 'p6-next', issuedAt: built.end, entryId: 'p6-entry', amountCents: 100, label: 'Probe' } satisfies Command);
        expect(next.status === 'accepted' && next.event.seq).toBe(log.length);
      }),
      params,
    );
  });
});
