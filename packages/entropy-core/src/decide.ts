import type { Command, DomainEvent } from '@entropy/contracts';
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
 * at the decision time, not at some far-future date.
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
      const payload =
        command.dueAt === undefined
          ? { title: command.title, importance: command.importance }
          : { title: command.title, importance: command.importance, dueAt: command.dueAt };
      return accept({ type: 'TaskCreated', entityId: command.taskId, occurredAt: at, payload });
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
      return accept({
        type: command.type === 'CompleteTask' ? 'TaskCompleted' : 'TaskReleased',
        entityId: command.taskId,
        occurredAt: at,
        payload: {},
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
