import { MONTHLY_BUDGET_ID, type Command, type DomainEvent } from '@entropy/contracts';
import { postponedDueAt } from './policy';
import { stateAt, type WorldState } from './state';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** An event before the engine assigns `id`, `seq`, `schemaVersion` and `commandId`. */
export type EventDraft = DistributiveOmit<DomainEvent, 'id' | 'seq' | 'schemaVersion' | 'commandId'>;

export type Decision = { readonly ok: true; readonly draft: EventDraft } | { readonly ok: false; readonly reason: string };

const reject = (reason: string): Decision => ({ ok: false, reason });
const accept = (draft: EventDraft): Decision => ({ ok: true, draft });

/**
 * The state a command is decided against: the log reconstructed at the command's own time,
 * `issuedAt`. Because `decide` first rejects a command dated before the latest event (E-7),
 * every event in `log` is at or before `issuedAt`, so the whole log is included, and
 * time-dependent values (overdue, age since added, review-age and leak signals) are evaluated
 * at the decision time, not at some far-future date..
 */
export function stateForDecision(log: readonly DomainEvent[], command: Command): WorldState {
  return stateAt(log, command.issuedAt);
}

/**
 * Validates a schema-valid command against the current state of `log` (E-2, E-7)
 * and returns the event it would produce. Pure: nothing is appended here.
 */
export function decide(log: readonly DomainEvent[], command: Command): Decision {
  const latest = log.reduce((max, event) => Math.max(max, event.occurredAt), 0);
  if (command.issuedAt < latest) {
    return reject('A command cannot be dated before the latest recorded event.');
  }

  const current = stateForDecision(log, command);
  const at = command.issuedAt;
  const task = (id: string) => current.tasks.find((t) => t.id === id);
  const entryExists = (id: string) => current.budget.entries.some((e) => e.id === id);
  const subscription = (id: string) => current.budget.subscriptions.find((s) => s.id === id);

  switch (command.type) {
    case 'CreateTask': {
      if (task(command.taskId)) return reject(`Task ${command.taskId} already exists.`);
      const payload = {
        title: command.title,
        importance: command.importance,
        ...(command.dueAt === undefined ? {} : { dueAt: command.dueAt }),
        ...(command.bill === undefined ? {} : { bill: { amountCents: command.bill.amountCents } }),
      };
      return accept({ type: 'TaskCreated', entityId: command.taskId, occurredAt: at, payload });
    }
    case 'PostponeTask': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      if (existing.dueAt === undefined) {
        return reject(`Task "${existing.title}" has no due date. Choose a date with Reschedule instead.`);
      }
      const newDueAt = postponedDueAt(existing.dueAt, at);
      if (newDueAt === null) return reject('The postponed due date would be beyond the supported time range.');
      return accept({
        type: 'TaskPostponed',
        entityId: command.taskId,
        occurredAt: at,
        payload: { previousDueAt: existing.dueAt, newDueAt },
      });
    }
    case 'RescheduleTask': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      if (command.dueAt <= at) return reject('A rescheduled due date must be later than now.');
      if (existing.dueAt === command.dueAt) return reject(`Task "${existing.title}" is already due at that time.`);
      return accept({
        type: 'TaskRescheduled',
        entityId: command.taskId,
        occurredAt: at,
        payload: existing.dueAt === undefined ? { newDueAt: command.dueAt } : { previousDueAt: existing.dueAt, newDueAt: command.dueAt },
      });
    }
    case 'RestoreTaskPostponement': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      const change = existing.scheduleChanges.find((c) => c.eventId === command.postponementEventId);
      if (!change || change.kind !== 'postponed') {
        return reject(`Event ${command.postponementEventId} is not an effective postponement of "${existing.title}".`);
      }
      if (existing.restorablePostponementId !== command.postponementEventId || change.previousDueAt === undefined) {
        return reject(`That postponement of "${existing.title}" was superseded by a later scheduling change.`);
      }
      return accept({
        type: 'TaskPostponementRestored',
        entityId: command.taskId,
        occurredAt: at,
        payload: { postponementEventId: command.postponementEventId, restoredDueAt: change.previousDueAt },
      });
    }
    case 'StartFocusSession': {
      if (current.focus.sessions.some((s) => s.id === command.sessionId)) {
        return reject(`Focus session ${command.sessionId} already exists.`);
      }
      if (current.focus.openSessionId !== undefined) return reject('Another focus session is already open.');
      if (command.taskId !== undefined) {
        const target = task(command.taskId);
        if (!target) return reject(`Task ${command.taskId} does not exist.`);
        if (target.status !== 'active') return reject(`Task "${target.title}" is ${target.status}, not active.`);
      }
      return accept({
        type: 'FocusSessionStarted',
        entityId: command.sessionId,
        occurredAt: at,
        payload: command.taskId === undefined ? {} : { taskId: command.taskId },
      });
    }
    case 'PauseFocusSession':
    case 'ResumeFocusSession':
    case 'EndFocusSession': {
      const session = current.focus.sessions.find((s) => s.id === command.sessionId);
      if (!session) return reject(`Focus session ${command.sessionId} does not exist.`);
      const allowed =
        command.type === 'PauseFocusSession'
          ? session.status === 'running'
          : command.type === 'ResumeFocusSession'
            ? session.status === 'paused'
            : session.status !== 'ended';
      if (!allowed) return reject(`Focus session ${command.sessionId} is ${session.status}.`);
      const type =
        command.type === 'PauseFocusSession'
          ? 'FocusSessionPaused'
          : command.type === 'ResumeFocusSession'
            ? 'FocusSessionResumed'
            : 'FocusSessionEnded';
      return accept({ type, entityId: command.sessionId, occurredAt: at, payload: {} });
    }
    case 'ChangeTaskPriority': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      if (existing.importance === command.importance) return reject(`Task "${existing.title}" already has that importance.`);
      return accept({
        type: 'TaskPriorityChanged',
        entityId: command.taskId,
        occurredAt: at,
        payload: { importance: command.importance },
      });
    }
    case 'CompleteTask':
    case 'ReleaseTask': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is already ${existing.status}.`);
      if (command.type === 'ReleaseTask' && command.consciousChoiceId !== undefined) {
        const choice = current.consciousChoices.find((c) => c.id === command.consciousChoiceId);
        if (!choice) return reject('That Conscious Choice has not begun: protect a commitment first.');
        if (choice.complete) return reject('That Conscious Choice is already complete.');
        if (choice.protectedTaskId === command.taskId) {
          return reject('Choose a different commitment to release than the one you protected.');
        }
        return accept({
          type: 'TaskReleased',
          entityId: command.taskId,
          occurredAt: at,
          payload: { consciousChoiceId: command.consciousChoiceId },
        });
      }
      return accept({
        type: command.type === 'CompleteTask' ? 'TaskCompleted' : 'TaskReleased',
        entityId: command.taskId,
        occurredAt: at,
        payload: {},
      });
    }
    case 'ProtectTask': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      if (existing.protected) return reject(`Task "${existing.title}" already carries a gold seal.`);
      if (current.consciousChoices.some((c) => c.id === command.consciousChoiceId)) {
        return reject('That Conscious Choice already has a protected commitment.');
      }
      if (current.consciousChoices.some((c) => !c.complete)) {
        return reject('Finish the Conscious Choice already in progress before beginning another.');
      }
      return accept({
        type: 'TaskProtected',
        entityId: command.taskId,
        occurredAt: at,
        payload: { consciousChoiceId: command.consciousChoiceId },
      });
    }
    case 'RenameTask': {
      const existing = task(command.taskId);
      if (!existing) return reject(`Task ${command.taskId} does not exist.`);
      if (existing.status !== 'active') return reject(`Task "${existing.title}" is ${existing.status}, not active.`);
      if (existing.title === command.title) return reject(`Task "${existing.title}" already has that title.`);
      return accept({
        type: 'TaskRenamed',
        entityId: command.taskId,
        occurredAt: at,
        payload: { previousTitle: existing.title, title: command.title },
      });
    }
    case 'SetMonthlyBudgetLimit': {
      const previous = current.budget.monthlyLimitCents;
      if (previous === command.limitCents) return reject('The monthly budget limit is already that amount.');
      return accept({
        type: 'MonthlyBudgetLimitSet',
        entityId: MONTHLY_BUDGET_ID,
        occurredAt: at,
        payload: previous === undefined ? { limitCents: command.limitCents } : { limitCents: command.limitCents, previousLimitCents: previous },
      });
    }
    case 'VoidLedgerEntry': {
      const target = log.find((e) => e.id === command.targetEventId);
      if (!target) return reject(`Event ${command.targetEventId} does not exist.`);
      if (target.type !== 'IncomeAdded' && target.type !== 'ExpenseAdded') {
        return reject('Only an income or expense entry can be voided.');
      }
      const entry = current.budget.entries.find((e) => e.eventId === target.id);
      if (!entry) return reject(`Event ${command.targetEventId} does not exist.`);
      if (entry.voided) return reject(`Entry "${entry.label}" is already voided.`);
      return accept({
        type: 'LedgerEntryVoided',
        entityId: target.entityId,
        occurredAt: at,
        payload: { targetEventId: target.id, kind: entry.kind, amountCents: target.payload.amountCents },
      });
    }
    case 'AddIncome':
    case 'AddExpense': {
      if (entryExists(command.entryId)) return reject(`Entry ${command.entryId} already exists.`);
      return accept({
        type: command.type === 'AddIncome' ? 'IncomeAdded' : 'ExpenseAdded',
        entityId: command.entryId,
        occurredAt: at,
        payload: { amountCents: command.amountCents, label: command.label },
      });
    }
    case 'AddSubscription': {
      if (subscription(command.subscriptionId)) return reject(`Subscription ${command.subscriptionId} already exists.`);
      return accept({
        type: 'SubscriptionAdded',
        entityId: command.subscriptionId,
        occurredAt: at,
        payload: { name: command.name, amountCents: command.amountCents, cadence: command.cadence },
      });
    }
    case 'CancelSubscription': {
      const existing = subscription(command.subscriptionId);
      if (!existing) return reject(`Subscription ${command.subscriptionId} does not exist.`);
      if (existing.status === 'cancelled') return reject(`Subscription "${existing.name}" is already cancelled.`);
      return accept({ type: 'SubscriptionCancelled', entityId: command.subscriptionId, occurredAt: at, payload: {} });
    }
  }
}
