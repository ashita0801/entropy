import type { DomainEvent } from '@entropy/contracts';
import {
  DEFAULT_POLICY_SET,
  diffReplays,
  replayUnderPolicy,
  validatePolicySet,
  type PolicySet,
  type ReplayDiff,
  type ReplayValue,
} from '@entropy/core';
import { useMemo, useState, type FormEvent } from 'react';
import './enhancements.css';

interface PolicyReplayPanelProps {
  /** The real recorded history. Never modified. */
  readonly events: readonly DomainEvent[];
  /** The viewed time (from the Observatory). The replay is evaluated here. */
  readonly asOf: number;
  readonly describe: (event: DomainEvent) => string;
  readonly formatTime: (ms: number) => string;
  readonly formatCents: (cents: number) => string;
  /** Selects a cause event in the Engine Lens. */
  readonly onSelectEvent?: (event: DomainEvent) => void;
}

type Fields = { maxCost: string; months: string; hourly: string; lateFee: string };

const toText = (cents: number) => (cents / 100).toFixed(2);
const DEFAULT_FIELDS: Fields = {
  maxCost: toText(DEFAULT_POLICY_SET.leak.maxMonthlyCostCents),
  months: String(DEFAULT_POLICY_SET.leak.reviewAfterCalendarMonths),
  hourly: toText(DEFAULT_POLICY_SET.priceInTime.hourlyValueCents),
  lateFee: toText(DEFAULT_POLICY_SET.priceInTime.lateFeeCents),
};

/** "12" or "12.50" to integer cents; NaN for anything else. */
function cents(text: string): number {
  const m = /^\s*(\d{1,9})(?:\.(\d{1,2}))?\s*$/.exec(text);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : Number.NaN;
}

/** The labels visitors see for each rule, keyed by the validator's field names. */
const FIELD_LABEL: Record<string, { label: string; money: boolean }> = {
  maxMonthlyCostCents: { label: 'Leak: highest monthly cost', money: true },
  reviewAfterCalendarMonths: { label: 'Leak: months since added', money: false },
  hourlyValueCents: { label: 'Value of one work-hour', money: true },
  lateFeeCents: { label: 'Late fee per overdue bill', money: true },
};

/**
 * The validator speaks in code ("hourlyValueCents must be a whole number from 100 to 1000000."). Visitors
 * typed amounts, so say it in their words: the field's label and the range in normal money units.
 */
export function plainProblem(raw: string): string {
  const m = /^(\w+) must be a whole number from (-?\d+) to (-?\d+)\.$/.exec(raw);
  const field = m ? FIELD_LABEL[m[1]!] : undefined;
  if (!m || !field) return raw;
  const [min, max] = [Number(m[2]), Number(m[3])];
  return field.money
    ? `${field.label}: enter an amount from ${toText(min)} to ${toText(max)}, such as ${toText(Math.min(Math.max(2500, min), max))}.`
    : `${field.label}: enter a whole number of months from ${min} to ${max}.`;
}

const KIND_LABEL: Record<ReplayDiff['kind'], string> = {
  leak: 'Leak classification',
  cost: 'Cost condition',
  review: 'Review-age condition',
  reviewDue: 'Review due',
  hours: 'Work-hours',
  fee: 'Projected late fee',
  count: 'Leaking subscriptions',
};

const TOTAL_LABEL: Record<string, string> = {
  'total:leaks': 'All subscriptions',
  'total:lateFees': 'All billed tasks',
  'total:monthlyHours': 'Monthly commitments',
};

/**
 * "What if the rules were different?" Replays the recorded history under a hypothetical policy and
 * lists every derived value that would change, with the recorded events behind it. Records nothing.
 */
export function PolicyReplayPanel({ events, asOf, describe, formatTime, formatCents, onSelectEvent }: PolicyReplayPanelProps) {
  const [fields, setFields] = useState<Fields>(DEFAULT_FIELDS);
  const [applied, setApplied] = useState<PolicySet>();
  const [errors, setErrors] = useState<string[]>([]);
  const result = useMemo(() => {
    if (!applied) return undefined;
    return diffReplays(replayUnderPolicy(events, asOf), replayUnderPolicy(events, asOf, applied));
  }, [applied, events, asOf]);

  const value = (diff: ReplayDiff, v: ReplayValue) => {
    if (v === null) return 'never';
    if (typeof v === 'boolean') return diff.kind === 'leak' ? (v ? 'Leak' : 'Not a leak') : v ? 'Met' : 'Not met';
    if (diff.kind === 'reviewDue') return formatTime(v);
    if (diff.kind === 'hours') return `${v.toFixed(1)} work-hours`;
    if (diff.kind === 'fee') return formatCents(v);
    return String(v);
  };

  function run(event: FormEvent) {
    event.preventDefault();
    const policy: PolicySet = {
      leak: { maxMonthlyCostCents: cents(fields.maxCost), reviewAfterCalendarMonths: Number(fields.months) },
      priceInTime: { hourlyValueCents: cents(fields.hourly), lateFeeCents: cents(fields.lateFee) },
    };
    const problems = validatePolicySet(policy).map(plainProblem);
    setErrors(problems);
    setApplied(problems.length === 0 ? policy : undefined);
  }

  function reset() {
    setFields(DEFAULT_FIELDS);
    setApplied(undefined);
    setErrors([]);
  }

  const field = (key: keyof Fields, label: string, hint: string) => (
    <label className="replay-field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={fields[key]}
        aria-describedby={`replay-hint-${key}`}
        onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
      />
      <small id={`replay-hint-${key}`}>{hint}</small>
    </label>
  );

  return (
    <section className={`panel policy-replay${applied ? ' is-hypothetical' : ''}`} aria-labelledby="replay-heading" data-testid="policy-replay">
      <h2 id="replay-heading">What if the rules were different?</h2>
      <p className="note">
        Replays the recorded history at {formatTime(asOf)} under different rules. Only derived values can change;
        recorded decisions, such as a postponed due date, stay as they were. Illustrative, not financial advice.
      </p>
      <form onSubmit={run}>
        <div className="replay-fields">
          {field('maxCost', 'Leak: highest monthly cost', 'Recorded rule: 1000.00')}
          {field('months', 'Leak: months since added', 'Recorded rule: 1 calendar month')}
          {field('hourly', 'Value of one work-hour', 'Recorded rule: 25.00')}
          {field('lateFee', 'Late fee per overdue bill', 'Recorded rule: 15.00')}
        </div>
        <div className="row">
          <button type="submit">Run replay</button>
          <button type="button" onClick={reset} disabled={!applied && errors.length === 0}>
            Return to recorded rules
          </button>
        </div>
      </form>
      {errors.length > 0 && (
        <ul className="message error" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div aria-live="polite" data-testid="replay-summary">
        {result && (
          <p>
            <span className="badge hypothetical">Hypothetical scenario, not recorded</span>{' '}
            {result.length === 0
              ? 'Nothing would change under these rules.'
              : `${result.length} derived value${result.length === 1 ? '' : 's'} would change.`}
          </p>
        )}
      </div>
      {result && result.length > 0 && (
        <table className="replay-diff">
          <caption className="visually-hidden">Derived values under the recorded and the hypothetical rules</caption>
          <thead>
            <tr>
              <th scope="col">Value</th>
              <th scope="col">Recorded rules</th>
              <th scope="col">Hypothetical</th>
              <th scope="col">Why (recorded events)</th>
            </tr>
          </thead>
          <tbody>
            {result.map((diff) => (
              <tr key={diff.metricId} data-metric={diff.metricId}>
                <th scope="row">
                  {diff.subject ?? TOTAL_LABEL[diff.metricId] ?? diff.metricId}: {KIND_LABEL[diff.kind]}
                </th>
                <td>{value(diff, diff.before)}</td>
                <td>{value(diff, diff.after)}</td>
                <td>
                  <ul className="replay-causes">
                    {diff.causeEventIds.slice(0, 4).map((id) => {
                      const cause = events.find((e) => e.id === id);
                      if (!cause) return null;
                      return (
                        <li key={id}>
                          {onSelectEvent ? (
                            <button type="button" className="link-button" onClick={() => onSelectEvent(cause)}>
                              {describe(cause)}
                            </button>
                          ) : (
                            describe(cause)
                          )}
                        </li>
                      );
                    })}
                    {diff.causeEventIds.length > 4 && <li>and {diff.causeEventIds.length - 4} more</li>}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
