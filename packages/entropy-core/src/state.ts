import type { DomainEvent, Importance } from '@entropy/contracts';
import { assertTimeMs, reviewDueAt, SUBSCRIPTION_LEAK_POLICY } from './policy';

export type TaskStatus = 'active' | 'completed' | 'released';

export interface TaskView {
  readonly id: string;
  readonly title: string;
  readonly importance: Importance;
  readonly dueAt: number | undefined;
  readonly status: TaskStatus;
  readonly createdAt: number;
  /** When the task was completed or released. */
  readonly closedAt: number | undefined;
  /** Active, has a due time, and that time is before `asOf`. */
  readonly overdue: boolean;
}

export interface LedgerEntry {
  readonly id: string;
  readonly kind: 'income' | 'expense';
  readonly amountCents: number;
  readonly label: string;
  readonly occurredAt: number;
}

export interface SubscriptionView {
  readonly id: string;
  readonly name: string;
  readonly amountCents: number;
  readonly cadence: 'monthly';
  readonly status: 'active' | 'cancelled';
  /** `occurredAt` of the `SubscriptionAdded` event. */
  readonly startedAt: number;
  readonly cancelledAt: number | undefined;
  /**
   * Age since added: `asOf - startedAt`, in ms. The owner-approved MVP proxy for review age (D-02).
   * It is not a last-reviewed time (the contract has no review event); cancellation does not reset it.
   */
  readonly ageSinceAddedMs: number;
  /**
   * One UTC calendar month after `startedAt` (policy `SUBSCRIPTION_LEAK_POLICY`), or `null` when that
   * instant is beyond `MAX_TIME_MS`; the review-age signal is then never due.
   */
  readonly reviewDueAt: number | null;
  /** Cost signal: `amountCents <= maxMonthlyCostCents`. Independent of age. */
  readonly costSignal: boolean;
  /** Review-age signal: `asOf >= reviewDueAt`. Independent of cost. */
  readonly reviewAgeSignal: boolean;
  /** Active and both signals. A classification only; nothing is cancelled. */
  readonly isLeak: boolean;
}

export interface BudgetState {
  readonly entries: readonly LedgerEntry[];
  readonly incomeCents: number;
  readonly expenseCents: number;
  /** Recorded income minus recorded expenses. Subscription charges are not deducted (D-03, open decision O-3). */
  readonly recordedBalanceCents: number;
  readonly subscriptions: readonly SubscriptionView[];
  /** Sum of active monthly subscription amounts: an expected commitment, not an actual expense. */
  readonly activeMonthlyCents: number;
}

export interface WorldState {
  readonly asOf: number;
  /** Number of events folded into this state. */
  readonly eventCount: number;
  readonly tasks: readonly TaskView[];
  readonly budget: BudgetState;
}

/** Log order: `(occurredAt, seq)`. Returns a new array; the input is not modified. */
export function sortEvents(log: readonly DomainEvent[]): DomainEvent[] {
  return [...log].sort((a, b) => a.occurredAt - b.occurredAt || a.seq - b.seq);
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/**
 * Reconstructs state at `asOf` from the events with `occurredAt <= asOf` (E-5).
 * Pure: it reads no clock and does not modify `log`.
 */
export function stateAt(log: readonly DomainEvent[], asOf: number): WorldState {
  assertTimeMs(asOf, 'asOf');
  const tasks = new Map<string, Mutable<Omit<TaskView, 'overdue'>>>();
  const entries: LedgerEntry[] = [];
  const subscriptions = new Map<
    string,
    Mutable<Omit<SubscriptionView, 'ageSinceAddedMs' | 'reviewDueAt' | 'costSignal' | 'reviewAgeSignal' | 'isLeak'>>
  >();
  let eventCount = 0;

  for (const event of sortEvents(log)) {
    if (event.occurredAt > asOf) break;
    eventCount += 1;
    switch (event.type) {
      case 'TaskCreated':
        tasks.set(event.entityId, {
          id: event.entityId,
          title: event.payload.title,
          importance: event.payload.importance,
          dueAt: event.payload.dueAt,
          status: 'active',
          createdAt: event.occurredAt,
          closedAt: undefined,
        });
        break;
      case 'TaskPriorityChanged': {
        const task = tasks.get(event.entityId);
        if (task) task.importance = event.payload.importance;
        break;
      }
      case 'TaskCompleted':
      case 'TaskReleased': {
        const task = tasks.get(event.entityId);
        if (task) {
          task.status = event.type === 'TaskCompleted' ? 'completed' : 'released';
          task.closedAt = event.occurredAt;
        }
        break;
      }
      case 'IncomeAdded':
      case 'ExpenseAdded':
        entries.push({
          id: event.entityId,
          kind: event.type === 'IncomeAdded' ? 'income' : 'expense',
          amountCents: event.payload.amountCents,
          label: event.payload.label,
          occurredAt: event.occurredAt,
        });
        break;
      case 'SubscriptionAdded':
        subscriptions.set(event.entityId, {
          id: event.entityId,
          name: event.payload.name,
          amountCents: event.payload.amountCents,
          cadence: event.payload.cadence,
          status: 'active',
          startedAt: event.occurredAt,
          cancelledAt: undefined,
        });
        break;
      case 'SubscriptionCancelled': {
        const subscription = subscriptions.get(event.entityId);
        if (subscription) {
          subscription.status = 'cancelled';
          subscription.cancelledAt = event.occurredAt;
        }
        break;
      }
    }
  }

  const incomeCents = sum(entries.filter((e) => e.kind === 'income').map((e) => e.amountCents));
  const expenseCents = sum(entries.filter((e) => e.kind === 'expense').map((e) => e.amountCents));
  const subscriptionList: SubscriptionView[] = [...subscriptions.values()].map((subscription) => {
    const dueAt = reviewDueAt(subscription.startedAt);
    const costSignal = subscription.amountCents <= SUBSCRIPTION_LEAK_POLICY.maxMonthlyCostCents;
    const reviewAgeSignal = dueAt !== null && asOf >= dueAt;
    return {
      ...subscription,
      ageSinceAddedMs: asOf - subscription.startedAt,
      reviewDueAt: dueAt,
      costSignal,
      reviewAgeSignal,
      isLeak: subscription.status === 'active' && costSignal && reviewAgeSignal,
    };
  });

  return {
    asOf,
    eventCount,
    tasks: [...tasks.values()].map((task) => ({
      ...task,
      overdue: task.status === 'active' && task.dueAt !== undefined && task.dueAt < asOf,
    })),
    budget: {
      entries,
      incomeCents,
      expenseCents,
      recordedBalanceCents: incomeCents - expenseCents,
      subscriptions: subscriptionList,
      activeMonthlyCents: sum(subscriptionList.filter((s) => s.status === 'active').map((s) => s.amountCents)),
    },
  };
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
