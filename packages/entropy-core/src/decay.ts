/**
 * The Decay (enhancement pack F3) and the ghost diff. Pure reads of recorded state; nothing is
 * appended and no state is changed.
 *
 * Decay is how neglected the viewed moment is, from real signals only. `DECAY_POLICY` is a
 * presentation rule (how many signals make each level), versioned like the others but not an
 * engine policy: it changes no derived value except the level itself.
 */
import type { DomainEvent } from '@entropy/contracts';
import { monthlyBudget, project } from './projection';
import { stateAt, type WorldState } from './state';

export const DECAY_POLICY = Object.freeze({
  id: 'decay-level',
  version: 1,
  /** Minimum signal count for levels 1, 2, 3 and 4. */
  thresholds: Object.freeze([1, 2, 4, 6] as const),
} as const);

export type DecayRealm = 'clockspire' | 'gilded-abyss';
export type DecaySignalKind = 'overdue-task' | 'postponed-task' | 'overdue-bill' | 'leaking-subscription' | 'over-budget';

export interface DecaySignal {
  readonly kind: DecaySignalKind;
  readonly count: number;
  /** IDs of the tasks or subscriptions behind it (the budget uses `monthly-budget`). */
  readonly entityIds: readonly string[];
}

export interface Decay {
  readonly realm: DecayRealm;
  readonly asOf: number;
  /** 0 pristine to 4 ruin. */
  readonly level: 0 | 1 | 2 | 3 | 4;
  readonly total: number;
  /** Only signals with a count above zero. */
  readonly signals: readonly DecaySignal[];
}

export function decayLevel(total: number): Decay['level'] {
  const [l1, l2, l3, l4] = DECAY_POLICY.thresholds;
  return total >= l4 ? 4 : total >= l3 ? 3 : total >= l2 ? 2 : total >= l1 ? 1 : 0;
}

/**
 * Decay of one realm in `state` (recorded, or a projection's `at` state for a future time).
 * Clockspire: overdue tasks, tasks with a postponement in effect, billed tasks past due.
 * Gilded Abyss: leaking subscriptions, billed tasks past due (a projected late fee), and being over
 * the monthly budget limit.
 */
export function decayOf(state: WorldState, realm: DecayRealm): Decay {
  const active = state.tasks.filter((t) => t.status === 'active');
  const ids = <T extends { id: string }>(list: readonly T[]) => list.map((x) => x.id);
  const overdueBills = active.filter((t) => t.bill !== undefined && t.dueAt !== undefined && state.asOf > t.dueAt);
  const candidates: DecaySignal[] =
    realm === 'clockspire'
      ? [
          { kind: 'overdue-task', count: active.filter((t) => t.overdue).length, entityIds: ids(active.filter((t) => t.overdue)) },
          { kind: 'postponed-task', count: active.filter((t) => t.postponementCount > 0).length, entityIds: ids(active.filter((t) => t.postponementCount > 0)) },
          { kind: 'overdue-bill', count: overdueBills.length, entityIds: ids(overdueBills) },
        ]
      : [
          {
            kind: 'leaking-subscription',
            count: state.budget.subscriptions.filter((s) => s.isLeak).length,
            entityIds: ids(state.budget.subscriptions.filter((s) => s.isLeak)),
          },
          { kind: 'overdue-bill', count: overdueBills.length, entityIds: ids(overdueBills) },
          { kind: 'over-budget', count: monthlyBudget(state).over ? 1 : 0, entityIds: monthlyBudget(state).over ? ['monthly-budget'] : [] },
        ];
  const signals = candidates.filter((s) => s.count > 0);
  const total = signals.reduce((sum, s) => sum + s.count, 0);
  return { realm, asOf: state.asOf, level: decayLevel(total), total, signals };
}

export type GhostChangeKind =
  | 'task-created'
  | 'task-closed'
  | 'task-becomes-overdue'
  | 'task-no-longer-overdue'
  | 'subscription-added'
  | 'subscription-cancelled'
  | 'subscription-becomes-leak'
  | 'subscription-no-longer-leak'
  | 'late-fee'
  | 'charges';

export interface GhostChange {
  readonly kind: GhostChangeKind;
  readonly subject: string;
  /** Charges: count and total cents. Late fee: the fee in cents. */
  readonly count?: number;
  readonly cents?: number;
}

export interface GhostDiff {
  /** 'projected': the viewed time is after now (nothing here is recorded). 'later': the viewed time
   *  is before now; these are recorded changes that come after it. 'none': viewing now. */
  readonly direction: 'projected' | 'later' | 'none';
  readonly changes: readonly GhostChange[];
}

/** What differs between now and the viewed time. Pure; appends nothing. */
export function ghostDiff(log: readonly DomainEvent[], now: number, viewAt: number): GhostDiff {
  if (viewAt === now) return { direction: 'none', changes: [] };
  const future = viewAt > now;
  const projection = future ? project(log, { fromAsOf: now, toAsOf: viewAt }) : undefined;
  const [from, to] = future ? [stateAt(log, now), projection!.at] : [stateAt(log, viewAt), stateAt(log, now)];
  const changes: GhostChange[] = [];
  for (const task of to.tasks) {
    const before = from.tasks.find((t) => t.id === task.id);
    if (!before) changes.push({ kind: 'task-created', subject: task.title });
    else if (before.status === 'active' && task.status !== 'active') changes.push({ kind: 'task-closed', subject: task.title });
    if (task.overdue && !before?.overdue) changes.push({ kind: 'task-becomes-overdue', subject: task.title });
    if (before?.overdue && !task.overdue && task.status === 'active') changes.push({ kind: 'task-no-longer-overdue', subject: task.title });
  }
  for (const sub of to.budget.subscriptions) {
    const before = from.budget.subscriptions.find((s) => s.id === sub.id);
    if (!before) changes.push({ kind: 'subscription-added', subject: sub.name });
    else if (before.status === 'active' && sub.status === 'cancelled') changes.push({ kind: 'subscription-cancelled', subject: sub.name });
    if (sub.isLeak && !before?.isLeak) changes.push({ kind: 'subscription-becomes-leak', subject: sub.name });
    if (before?.isLeak && !sub.isLeak) changes.push({ kind: 'subscription-no-longer-leak', subject: sub.name });
  }
  if (projection) {
    for (const fee of projection.lateFees) changes.push({ kind: 'late-fee', subject: fee.title, cents: fee.feeCents });
    const byName = new Map<string, { count: number; cents: number }>();
    for (const c of projection.charges) {
      const entry = byName.get(c.name) ?? { count: 0, cents: 0 };
      byName.set(c.name, { count: entry.count + 1, cents: entry.cents + c.amountCents });
    }
    for (const [name, { count, cents }] of byName) changes.push({ kind: 'charges', subject: name, count, cents });
  }
  return { direction: future ? 'projected' : 'later', changes };
}
