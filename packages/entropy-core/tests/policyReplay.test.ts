import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY_SET,
  DEMO_NOW,
  diffReplays,
  lateFeesAt,
  replayUnderPolicy,
  resetDemo,
  stateAt,
  validatePolicySet,
  workHours,
  type PolicySet,
} from '../src/index';
import { build, stepsArb } from './invariantSteps';

const DAY = 86_400_000;
const with_ = (patch: { leak?: Partial<PolicySet['leak']>; priceInTime?: Partial<PolicySet['priceInTime']> }): PolicySet => ({
  leak: { ...DEFAULT_POLICY_SET.leak, ...patch.leak },
  priceInTime: { ...DEFAULT_POLICY_SET.priceInTime, ...patch.priceInTime },
});

describe('policy replay', () => {
  it('under the recorded policy reproduces the recorded derived values exactly', () => {
    fc.assert(
      fc.property(stepsArb, fc.integer({ min: 0, max: 40 }), (steps, ahead) => {
        const { engine, end } = build(steps);
        const log = engine.history();
        const asOf = end + ahead * DAY;
        const replay = replayUnderPolicy(log, asOf);
        const recorded = stateAt(log, asOf);
        expect(replay.hypothetical).toBe(false);
        for (const sub of recorded.budget.subscriptions) {
          expect(replay.subscriptions.find((s) => s.id === sub.id)).toMatchObject({
            reviewDueAt: sub.reviewDueAt,
            costSignal: sub.costSignal,
            reviewAgeSignal: sub.reviewAgeSignal,
            isLeak: sub.isLeak,
            monthlyWorkHours: workHours(sub.amountCents),
          });
        }
        const fees = lateFeesAt(recorded.tasks, asOf);
        expect(replay.totalLateFeeCents).toBe(fees.reduce((s, f) => s + f.feeCents, 0));
        expect(diffReplays(replay, replayUnderPolicy(log, asOf))).toEqual([]);
      }),
      { seed: 20261202, numRuns: 60 },
    );
  });

  it('never changes the log or recorded state, whatever the scenario (I4, I5)', () => {
    const policyArb = fc.record({
      leak: fc.record({ maxMonthlyCostCents: fc.integer({ min: 1, max: 10_000_000 }), reviewAfterCalendarMonths: fc.integer({ min: 1, max: 24 }) }),
      priceInTime: fc.record({ hourlyValueCents: fc.integer({ min: 100, max: 1_000_000 }), lateFeeCents: fc.integer({ min: 0, max: 1_000_000 }) }),
    });
    fc.assert(
      fc.property(stepsArb, policyArb, (steps, policy) => {
        const { engine, end } = build(steps);
        const log = engine.history();
        const before = JSON.stringify(log);
        const recorded = stateAt(log, end);
        diffReplays(replayUnderPolicy(log, end), replayUnderPolicy(log, end, policy));
        expect(JSON.stringify(engine.history())).toBe(before);
        expect(stateAt(log, end)).toEqual(recorded);
      }),
      { seed: 20261202, numRuns: 60 },
    );
  });

  it('on the demo: a lower leak limit and a shorter review period flag subscriptions, with their source events', () => {
    const log = resetDemo().history();
    const base = replayUnderPolicy(log, DEMO_NOW);
    expect(base.leakCount).toBe(0);
    // Review after 0 months is not allowed; instead look at 28 Dec, after both review dates, with a 15.00 limit.
    const at = Date.UTC(2026, 11, 28, 13);
    const recorded = replayUnderPolicy(log, at);
    const strict = replayUnderPolicy(log, at, with_({ leak: { maxMonthlyCostCents: 1_500 } }));
    expect(recorded.leakCount).toBe(2);
    expect(strict.leakCount).toBe(1);
    const diff = diffReplays(recorded, strict);
    const leak = diff.find((d) => d.kind === 'leak')!;
    expect(leak).toMatchObject({ subject: 'AetherStream Ultra', before: true, after: false });
    expect(leak.causeEventIds).toEqual(log.filter((e) => e.entityId === leak.metricId.split(':')[1]).map((e) => e.id));
    expect(diff.find((d) => d.metricId === 'total:leaks')).toMatchObject({ before: 2, after: 1 });
  });

  it('a different hourly value changes only work-hours; a different late fee changes only fees', () => {
    const log = resetDemo().history();
    const base = replayUnderPolicy(log, DEMO_NOW);
    const hourly = diffReplays(base, replayUnderPolicy(log, DEMO_NOW, with_({ priceInTime: { hourlyValueCents: 5_000 } })));
    expect(hourly.length).toBeGreaterThan(0);
    expect(hourly.every((d) => d.kind === 'hours')).toBe(true);
    const total = hourly.find((d) => d.metricId === 'total:monthlyHours')!;
    expect(total).toMatchObject({ before: 3_000 / 2_500, after: 3_000 / 5_000 });
    expect(total.causeEventIds.length).toBeGreaterThan(0);
    // The demo has no billed task, so a different late fee changes nothing at all.
    expect(diffReplays(base, replayUnderPolicy(log, DEMO_NOW, with_({ priceInTime: { lateFeeCents: 9_999 } })))).toEqual([]);
  });

  it('rejects an invalid scenario with one message per field', () => {
    expect(validatePolicySet(DEFAULT_POLICY_SET)).toEqual([]);
    const bad = with_({ leak: { maxMonthlyCostCents: 0, reviewAfterCalendarMonths: 1.5 }, priceInTime: { hourlyValueCents: 50 } });
    expect(validatePolicySet(bad)).toHaveLength(3);
    expect(() => replayUnderPolicy([], DEMO_NOW, bad)).toThrow(RangeError);
  });
});
