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
  /** Explicit bill metadata from `TaskCreated` (Option B), or undefined. Never inferred. */
  readonly bill: { readonly amountCents: number } | undefined;
  /**
   * Effective scheduling changes, oldest first. A postponement or reschedule pushes one entry; a
   * restoration removes the latest entry (the postponement it undid).
   */
  readonly scheduleChanges: readonly ScheduleChange[];
  /** Effective postponements still in `scheduleChanges`. A task with one or more is a Drifter candidate. */
  readonly postponementCount: number;
  /** The `TaskPostponed` event a Restore may undo: the latest effective change, if it is a postponement. */
  readonly restorablePostponementId: string | undefined;
  /** Gold seal from an accepted `TaskProtected`: a record of intention, not a lock. */
  readonly protected: boolean;
}

/** One Conscious Choice: one protected task and, once complete, one different released task. */
export interface ConsciousChoiceView {
  readonly id: string;
  readonly protectedTaskId: string;
  readonly protectedAt: number;
  readonly releasedTaskId: string | undefined;
  readonly releasedAt: number | undefined;
  readonly complete: boolean;
}

export interface ScheduleChange {
  readonly eventId: string;
  readonly kind: 'postponed' | 'rescheduled';
  readonly previousDueAt: number | undefined;
  readonly newDueAt: number;
  readonly occurredAt: number;
}

export type FocusSessionStatus = 'running' | 'paused' | 'ended';

export interface FocusSessionView {
  readonly id: string;
  readonly taskId: string | undefined;
  readonly status: FocusSessionStatus;
  readonly startedAt: number;
  readonly endedAt: number | undefined;
  /** Running time from start/pause/resume/end events up to `asOf`; paused time excluded. */
  readonly focusedMs: number;
}

export interface FocusState {
  readonly sessions: readonly FocusSessionView[];
  /** The session that is running or paused, if any. At most one per world. */
  readonly openSessionId: string | undefined;
}

export interface LedgerEntry {
  readonly id: string;
  readonly kind: 'income' | 'expense';
  readonly amountCents: number;
  readonly label: string;
  readonly occurredAt: number;
  /** ID of the `IncomeAdded`/`ExpenseAdded` event that recorded this entry. */
  readonly eventId: string;
  /** Reversed by a `LedgerEntryVoided` event. A voided entry stays in history but counts for nothing. */
  readonly voided: boolean;
  readonly voidedAt: number | undefined;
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
  /** Latest `MonthlyBudgetLimitSet` amount, or undefined if no limit was set. */
  readonly monthlyLimitCents: number | undefined;
}

export interface WorldState {
  readonly asOf: number;
  /** Number of events folded into this state. */
  readonly eventCount: number;
  readonly tasks: readonly TaskView[];
  readonly budget: BudgetState;
  readonly focus: FocusState;
  /** Conscious Choices in the order they were begun. At most one is incomplete. */
  readonly consciousChoices: readonly ConsciousChoiceView[];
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
  const tasks = new Map<
    string,
    Mutable<Omit<TaskView, 'overdue' | 'scheduleChanges' | 'postponementCount' | 'restorablePostponementId'>> & {
      scheduleChanges: ScheduleChange[];
    }
  >();
  const sessions = new Map<
    string,
    { id: string; taskId: string | undefined; status: FocusSessionStatus; startedAt: number; endedAt: number | undefined; accumulatedMs: number; runningSince: number | undefined }
  >();
  const entries: Mutable<LedgerEntry>[] = [];
  let monthlyLimitCents: number | undefined;
  const subscriptions = new Map<
    string,
    Mutable<Omit<SubscriptionView, 'ageSinceAddedMs' | 'reviewDueAt' | 'costSignal' | 'reviewAgeSignal' | 'isLeak'>>
  >();
  const choices = new Map<string, Mutable<ConsciousChoiceView>>();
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
          bill: event.payload.bill === undefined ? undefined : { amountCents: event.payload.bill.amountCents },
          scheduleChanges: [],
          protected: false,
        });
        break;
      case 'TaskProtected': {
        const task = tasks.get(event.entityId);
        if (task) {
          task.protected = true;
          choices.set(event.payload.consciousChoiceId, {
            id: event.payload.consciousChoiceId,
            protectedTaskId: event.entityId,
            protectedAt: event.occurredAt,
            releasedTaskId: undefined,
            releasedAt: undefined,
            complete: false,
          });
        }
        break;
      }
      case 'TaskPostponed':
      case 'TaskRescheduled': {
        const task = tasks.get(event.entityId);
        if (task) {
          task.scheduleChanges.push({
            eventId: event.id,
            kind: event.type === 'TaskPostponed' ? 'postponed' : 'rescheduled',
            previousDueAt: event.payload.previousDueAt,
            newDueAt: event.payload.newDueAt,
            occurredAt: event.occurredAt,
          });
          task.dueAt = event.payload.newDueAt;
        }
        break;
      }
      case 'TaskPostponementRestored': {
        const task = tasks.get(event.entityId);
        if (task) {
          const latest = task.scheduleChanges.at(-1);
          if (latest?.eventId === event.payload.postponementEventId) task.scheduleChanges.pop();
          task.dueAt = event.payload.restoredDueAt;
        }
        break;
      }
      case 'FocusSessionStarted':
        sessions.set(event.entityId, {
          id: event.entityId,
          taskId: event.payload.taskId,
          status: 'running',
          startedAt: event.occurredAt,
          endedAt: undefined,
          accumulatedMs: 0,
          runningSince: event.occurredAt,
        });
        break;
      case 'FocusSessionPaused':
      case 'FocusSessionEnded': {
        const session = sessions.get(event.entityId);
        if (session) {
          if (session.runningSince !== undefined) session.accumulatedMs += event.occurredAt - session.runningSince;
          session.runningSince = undefined;
          session.status = event.type === 'FocusSessionPaused' ? 'paused' : 'ended';
          if (event.type === 'FocusSessionEnded') session.endedAt = event.occurredAt;
        }
        break;
      }
      case 'FocusSessionResumed': {
        const session = sessions.get(event.entityId);
        if (session) {
          session.status = 'running';
          session.runningSince = event.occurredAt;
        }
        break;
      }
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
        // A release completes a Conscious Choice only with the same choice ID and a different task.
        const choiceId = event.type === 'TaskReleased' ? event.payload.consciousChoiceId : undefined;
        const choice = choiceId === undefined ? undefined : choices.get(choiceId);
        if (task && choice && !choice.complete && choice.protectedTaskId !== event.entityId) {
          choice.releasedTaskId = event.entityId;
          choice.releasedAt = event.occurredAt;
          choice.complete = true;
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
          eventId: event.id,
          voided: false,
          voidedAt: undefined,
        });
        break;
      case 'LedgerEntryVoided': {
        const entry = entries.find((e) => e.eventId === event.payload.targetEventId);
        if (entry && !entry.voided) {
          entry.voided = true;
          entry.voidedAt = event.occurredAt;
        }
        break;
      }
      case 'TaskRenamed': {
        const task = tasks.get(event.entityId);
        if (task) task.title = event.payload.title;
        break;
      }
      case 'MonthlyBudgetLimitSet':
        monthlyLimitCents = event.payload.limitCents;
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

  // A void reverses its entry's exact amount, so voided entries contribute nothing.
  const incomeCents = sum(entries.filter((e) => e.kind === 'income' && !e.voided).map((e) => e.amountCents));
  const expenseCents = sum(entries.filter((e) => e.kind === 'expense' && !e.voided).map((e) => e.amountCents));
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
    tasks: [...tasks.values()].map((task) => {
      const latest = task.scheduleChanges.at(-1);
      return {
        ...task,
        overdue: task.status === 'active' && task.dueAt !== undefined && task.dueAt < asOf,
        postponementCount: task.scheduleChanges.filter((change) => change.kind === 'postponed').length,
        restorablePostponementId: latest?.kind === 'postponed' ? latest.eventId : undefined,
      };
    }),
    focus: {
      sessions: [...sessions.values()].map(({ accumulatedMs, runningSince, ...session }) => ({
        ...session,
        focusedMs: accumulatedMs + (runningSince === undefined ? 0 : asOf - runningSince),
      })),
      openSessionId: [...sessions.values()].find((s) => s.status !== 'ended')?.id,
    },
    consciousChoices: [...choices.values()].map((choice) => ({ ...choice })),
    budget: {
      entries,
      incomeCents,
      expenseCents,
      recordedBalanceCents: incomeCents - expenseCents,
      subscriptions: subscriptionList,
      activeMonthlyCents: sum(subscriptionList.filter((s) => s.status === 'active').map((s) => s.amountCents)),
      monthlyLimitCents,
    },
  };
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
