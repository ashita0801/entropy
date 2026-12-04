import { DEFAULT_POLICY_SET, validatePolicySet, type PolicySet } from '@entropy/core';
import { describe, expect, it } from 'vitest';
import { plainProblem } from './PolicyReplayPanel';

const withField = (patch: (p: PolicySet) => PolicySet) => validatePolicySet(patch(DEFAULT_POLICY_SET));

describe('plainProblem: policy-replay errors in the visitor\u2019s words', () => {
  it('turns each validator message into the field label and a range in money units', () => {
    const hourly = withField((p) => ({ ...p, priceInTime: { ...p.priceInTime, hourlyValueCents: -500 } }));
    expect(hourly.map(plainProblem)).toEqual(['Value of one work-hour: enter an amount from 1.00 to 10000.00, such as 25.00.']);
    const maxCost = withField((p) => ({ ...p, leak: { ...p.leak, maxMonthlyCostCents: Number.NaN } }));
    expect(maxCost.map(plainProblem)).toEqual(['Leak: highest monthly cost: enter an amount from 0.01 to 100000.00, such as 25.00.']);
    const lateFee = withField((p) => ({ ...p, priceInTime: { ...p.priceInTime, lateFeeCents: -1 } }));
    expect(lateFee.map(plainProblem)).toEqual(['Late fee per overdue bill: enter an amount from 0.00 to 10000.00, such as 25.00.']);
    const months = withField((p) => ({ ...p, leak: { ...p.leak, reviewAfterCalendarMonths: 99 } }));
    expect(months.map(plainProblem)).toEqual(['Leak: months since added: enter a whole number of months from 1 to 24.']);
  });

  it('never shows a code-style field name, and reports every bad field', () => {
    const all = validatePolicySet({ leak: { maxMonthlyCostCents: -1, reviewAfterCalendarMonths: 0 }, priceInTime: { hourlyValueCents: 5, lateFeeCents: -9 } });
    expect(all).toHaveLength(4);
    for (const text of all.map(plainProblem)) expect(text).not.toMatch(/Cents|Months must|whole number from \d+ to \d+\./);
  });

  it('leaves an unknown message as it is', () => {
    expect(plainProblem('Something else.')).toBe('Something else.');
  });
});
