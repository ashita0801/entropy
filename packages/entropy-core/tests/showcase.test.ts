/**
 * Showcase demo verification (owner checklist). Each test sets up from the seed and performs the
 * interaction through the real engine; the seed itself must not have done it already.
 */
import type { Command } from '@entropy/contracts';
import { describe, expect, it } from 'vitest';
import {
  createShowcaseSeed,
  decayOf,
  demoAnchor,
  DEMO_NOW,
  diffReplays,
  DEFAULT_POLICY_SET,
  monthlyBudget,
  previewCancellation,
  project,
  replayUnderPolicy,
  resetShowcaseDemo,
  runwayEstimate,
  SHOWCASE_EVENT_COUNT,
  SHOWCASE_IDS as S,
  type Engine,
} from '../src/index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = DEMO_NOW;
let n = 0;
const send = (engine: Engine, input: Record<string, unknown>) => engine.submit({ commandId: `t-${++n}`, issuedAt: NOW, ...input } as Command);
const ok = (engine: Engine, input: Record<string, unknown>) => {
  const r = send(engine, input);
  if (r.status !== 'accepted') throw new Error(JSON.stringify(r));
  return r.event;
};
const task = (engine: Engine, id: string) => engine.stateAt(NOW).tasks.find((t) => t.id === id)!;

describe('showcase seed', () => {
  it('is deterministic, frozen, never later than its anchor, and has the documented size', () => {
    const a = createShowcaseSeed();
    expect(a).toHaveLength(SHOWCASE_EVENT_COUNT);
    expect(JSON.stringify(createShowcaseSeed())).toBe(JSON.stringify(a));
    expect(a.every((e) => e.occurredAt <= NOW && Object.isFrozen(e))).toBe(true);
  });

  it('is anchored to the load hour, never before DEMO_NOW', () => {
    expect(demoAnchor(0)).toBe(DEMO_NOW);
    expect(demoAnchor(DEMO_NOW + 3 * DAY + 25 * 60_000)).toBe(DEMO_NOW + 3 * DAY);
    const later = DEMO_NOW + 11 * DAY;
    expect(createShowcaseSeed(later).map((e) => e.occurredAt - later)).toEqual(createShowcaseSeed().map((e) => e.occurredAt - NOW));
  });
});

describe('Clockspire tasks are set up, not done', () => {
  const state = resetShowcaseDemo().stateAt(NOW);
  const t = (id: string) => state.tasks.find((x) => x.id === id)!;

  it('has an overdue billed task, one due within 24 hours, future, unscheduled, and all three importances', () => {
    expect(t(S.electricity)).toMatchObject({ status: 'active', overdue: true, bill: { amountCents: 8_640 }, importance: 3 });
    const report = t(S.report);
    expect(report.status).toBe('active');
    expect(report.dueAt! - NOW).toBeGreaterThan(0);
    expect(report.dueAt! - NOW).toBeLessThanOrEqual(24 * HOUR);
    expect(t(S.garden).dueAt! - NOW).toBeGreaterThan(DAY);
    expect(t(S.reading).dueAt).toBeUndefined();
    const active = state.tasks.filter((x) => x.status === 'active');
    expect(new Set(active.map((x) => x.importance))).toEqual(new Set([1, 2, 3]));
    expect(active.length).toBeGreaterThanOrEqual(9);
  });

  it('has exactly one Drifter, restorable, and history of a past completion, priority change and focus session', () => {
    const drifters = state.tasks.filter((x) => x.status === 'active' && x.postponementCount > 0);
    expect(drifters.map((x) => x.id)).toEqual([S.library]);
    expect(t(S.library).restorablePostponementId).toBeDefined();
    expect(t(S.rentPaid).status).toBe('completed');
    expect(state.focus.sessions).toEqual([expect.objectContaining({ id: S.focus, status: 'ended' })]);
    expect(state.focus.openSessionId).toBeUndefined();
    expect(state.consciousChoices).toEqual([]);
  });
});

describe('every Clockspire interaction works on the seed', () => {
  it('complete the overdue bill (Tick stops being concerned), complete another', () => {
    const e = resetShowcaseDemo();
    ok(e, { type: 'CompleteTask', taskId: S.electricity });
    expect(e.stateAt(NOW).tasks.some((x) => x.overdue)).toBe(false);
    ok(e, { type: 'CompleteTask', taskId: S.herbs });
  });

  it('restore the Drifter; postpone another to make a new one', () => {
    const e = resetShowcaseDemo();
    const before = task(e, S.library);
    ok(e, { type: 'RestoreTaskPostponement', taskId: S.library, postponementEventId: before.restorablePostponementId });
    expect(task(e, S.library)).toMatchObject({ postponementCount: 0, dueAt: before.scheduleChanges[0]!.previousDueAt });
    ok(e, { type: 'PostponeTask', taskId: S.train });
    expect(task(e, S.train).postponementCount).toBe(1);
  });

  it('rename, reschedule, release, create, candle postpone, and a full focus session', () => {
    const e = resetShowcaseDemo();
    ok(e, { type: 'RenameTask', taskId: S.blog, title: 'Draft the Kiroween Blog Post' });
    ok(e, { type: 'RescheduleTask', taskId: S.train, dueAt: NOW + 5 * DAY });
    ok(e, { type: 'ReleaseTask', taskId: S.watercolour });
    ok(e, { type: 'CreateTask', taskId: 'new', title: 'A new task', importance: 2 });
    ok(e, { type: 'PostponeTask', taskId: S.report }); // what the candle sends
    for (const type of ['StartFocusSession', 'PauseFocusSession', 'ResumeFocusSession', 'EndFocusSession']) {
      ok(e, { type, sessionId: 'focus-new', ...(type === 'StartFocusSession' ? { taskId: S.garden } : {}) });
    }
  });

  it('the Conscious Choice: protect one, release another, the choice completes', () => {
    const e = resetShowcaseDemo();
    ok(e, { type: 'ProtectTask', taskId: S.report, consciousChoiceId: 'choice' });
    expect(e.stateAt(NOW).consciousChoices[0]!.complete).toBe(false);
    ok(e, { type: 'ReleaseTask', taskId: S.watercolour, consciousChoiceId: 'choice' });
    expect(e.stateAt(NOW).consciousChoices[0]!.complete).toBe(true);
  });
});

describe('Gilded Abyss money and contracts', () => {
  const engine = resetShowcaseDemo();
  const state = engine.stateAt(NOW);
  const sub = (id: string) => state.budget.subscriptions.find((x) => x.id === id)!;

  it('has several incomes and expenses, and the duplicate can be voided', () => {
    // 5 incomes (four salaries and the freelance job) and 16 expenses: the 4 current ones plus 12 of earlier history (DEC-38)
    expect(state.budget.entries.filter((x) => x.kind === 'income')).toHaveLength(5);
    expect(state.budget.entries.filter((x) => x.kind === 'expense')).toHaveLength(16);
    const e = resetShowcaseDemo();
    const dup = e.stateAt(NOW).budget.entries.find((x) => x.id === S.duplicate)!;
    const before = e.stateAt(NOW).budget.expenseCents;
    ok(e, { type: 'VoidLedgerEntry', targetEventId: dup.eventId });
    expect(e.stateAt(NOW).budget.expenseCents).toBe(before - 6_420);
  });

  it('shows all three leak cases and a normal subscription, all active', () => {
    expect(sub(S.melodies)).toMatchObject({ status: 'active', costSignal: true, reviewAgeSignal: true, isLeak: true });
    expect(sub(S.cloud)).toMatchObject({ status: 'active', costSignal: true, reviewAgeSignal: false, isLeak: false });
    expect(sub(S.atelier)).toMatchObject({ status: 'active', costSignal: false, reviewAgeSignal: true, isLeak: false });
    expect(sub(S.gazette)).toMatchObject({ status: 'active', isLeak: false });
    // The young cheap one becomes a leak inside the Observatory's 14 days.
    const ahead = project(engine.history(), { fromAsOf: NOW, toAsOf: NOW + 14 * DAY }).at;
    expect(ahead.budget.subscriptions.find((x) => x.id === S.cloud)!.isLeak).toBe(true);
  });

  it('is over its monthly budget, and cancelling the expensive contract brings it back under', () => {
    expect(monthlyBudget(state)).toMatchObject({ limitCents: 120_000, activeSubscriptionCents: 130_598, over: true });
    const e = resetShowcaseDemo();
    expect(previewCancellation(e.history(), S.atelier, { fromAsOf: NOW, toAsOf: NOW + 90 * DAY })?.avoidedCents).toBeGreaterThan(0);
    ok(e, { type: 'CancelSubscription', subscriptionId: S.atelier });
    expect(monthlyBudget(e.stateAt(NOW)).over).toBe(false);
  });

  it('shows an estimated runway: three complete months of earlier history are seeded (DEC-38; see showcaseRunway.test.ts)', () => {
    expect(runwayEstimate(state)).toMatchObject({ estimable: true, monthsRounded: 3.4 });
  });

  it('policy replay changes values and the recorded rules give no difference', () => {
    const log = engine.history();
    const base = replayUnderPolicy(log, NOW);
    expect(diffReplays(base, replayUnderPolicy(log, NOW, DEFAULT_POLICY_SET))).toEqual([]);
    const strict = replayUnderPolicy(log, NOW, { ...DEFAULT_POLICY_SET, leak: { ...DEFAULT_POLICY_SET.leak, maxMonthlyCostCents: 500 } });
    expect(diffReplays(base, strict).find((d) => d.metricId === 'total:leaks')).toMatchObject({ before: 1, after: 0 });
  });
});

describe('Decay in the main demo comes from real conditions and drops after real actions', () => {
  it('Clockspire and Gilded Abyss start at level 2 and fall after paying the bill and cancelling', () => {
    const e = resetShowcaseDemo();
    expect(decayOf(e.stateAt(NOW), 'clockspire')).toMatchObject({ level: 2, total: 3 });
    expect(decayOf(e.stateAt(NOW), 'gilded-abyss')).toMatchObject({ level: 2, total: 3 });
    ok(e, { type: 'CompleteTask', taskId: S.electricity });
    ok(e, { type: 'CancelSubscription', subscriptionId: S.atelier });
    expect(decayOf(e.stateAt(NOW), 'clockspire').total).toBe(1);
    expect(decayOf(e.stateAt(NOW), 'gilded-abyss').total).toBe(1);
  });
});
