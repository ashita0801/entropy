import { CommandSchema, EVENT_SCHEMA_VERSION, type DomainEvent } from '@entropy/contracts';
import { decide } from './decide';
import { stateAt, type WorldState } from './state';

/**
 * Persistence boundary (handbook s10). The log is append-only (brief s5.5): a store offers no way
 * to delete, clear or rewrite events. World lifecycle stays outside the store (E-13, O-9):
 * "Start Empty World" creates a fresh store and leaves it empty; "Reset Demo World" creates a
 * fresh store and appends the deterministic demo seed. Neither touches an existing log.
 */
export interface EventStore {
  /** Appends the next event. Throws unless `event.seq` equals the current log length. */
  append(event: DomainEvent): void;
  /** The log in append order. Each returned array is frozen and never changes afterwards. */
  all(): readonly DomainEvent[];
}

export function createInMemoryEventStore(): EventStore {
  let events: readonly DomainEvent[] = Object.freeze([]);
  return {
    append(event) {
      if (event.seq !== events.length) {
        throw new Error(`Append-only log: expected seq ${events.length}, got ${event.seq}.`);
      }
      events = Object.freeze([...events, event]);
    },
    all: () => events,
  };
}

export type SubmitResult =
  | { readonly status: 'accepted'; readonly event: DomainEvent }
  | { readonly status: 'duplicate'; readonly event: DomainEvent }
  | { readonly status: 'rejected'; readonly reason: string };

export interface Engine {
  /** Validates and, if accepted, appends exactly one event (E-2 to E-4). */
  submit(input: unknown): SubmitResult;
  history(): readonly DomainEvent[];
  stateAt(asOf: number): WorldState;
}

export function createEngine(store: EventStore): Engine {
  return {
    submit(input) {
      const parsed = CommandSchema.safeParse(input);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const where = issue && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return { status: 'rejected', reason: `Invalid command. ${where}${issue?.message ?? 'unknown error'}` };
      }
      const command = parsed.data;
      const log = store.all();

      const previous = log.find((event) => event.commandId === command.commandId);
      if (previous) return { status: 'duplicate', event: previous };

      const decision = decide(log, command);
      if (!decision.ok) return { status: 'rejected', reason: decision.reason };

      const seq = log.length;
      const event = deepFreeze({
        ...decision.draft,
        id: `evt-${seq + 1}`,
        seq,
        schemaVersion: EVENT_SCHEMA_VERSION,
        commandId: command.commandId,
      } as DomainEvent);
      store.append(event);
      return { status: 'accepted', event };
    },
    history: () => store.all(),
    stateAt: (asOf) => stateAt(store.all(), asOf),
  };
}

function deepFreeze<T extends object>(value: T): T {
  for (const nested of Object.values(value)) {
    if (nested !== null && typeof nested === 'object') deepFreeze(nested);
  }
  return Object.freeze(value);
}
