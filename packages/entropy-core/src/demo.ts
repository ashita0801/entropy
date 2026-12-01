import { EventSchema, type DomainEvent } from '@entropy/contracts';
import { createEngine, createInMemoryEventStore, type Engine } from './engine';

/**
 * Fixed logical "now" for the demo (O-7, approved 2026-12-01): `Date.UTC(2026, 11, 1, 12, 0, 0)`.
 * It is a constant, not the system clock; every seed time is an offset from it.
 */
export const DEMO_NOW = 1_796_126_400_000;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * The contract-compatible seven-event seed (O-10, approved 2026-12-01). Amounts are integer cents;
 * importance 3 is High and 2 is Medium (O-1). Sorted by `(occurredAt, seq)`; events 03 and 04 share a time.
 */
const demoEvents = [
  {
    id: 'demo-evt-01',
    seq: 0,
    occurredAt: DEMO_NOW - 6 * DAY_MS,
    entityId: 'demo-income-stipend',
    type: 'IncomeAdded',
    schemaVersion: 1,
    commandId: 'demo-command-01',
    payload: { amountCents: 320_000, label: 'Stipend' },
  },
  {
    id: 'demo-evt-02',
    seq: 1,
    occurredAt: DEMO_NOW - 5 * DAY_MS,
    entityId: 'demo-task-architecture',
    type: 'TaskCreated',
    schemaVersion: 1,
    commandId: 'demo-command-02',
    payload: { title: 'Submit Systems Architecture Draft', importance: 3, dueAt: DEMO_NOW + DAY_MS },
  },
  {
    id: 'demo-evt-03',
    seq: 2,
    occurredAt: DEMO_NOW - 4 * DAY_MS,
    entityId: 'demo-task-cloud-invoice',
    type: 'TaskCreated',
    schemaVersion: 1,
    commandId: 'demo-command-03',
    payload: { title: 'Pay Cloud Server Invoice', importance: 3, dueAt: DEMO_NOW - DAY_MS },
  },
  {
    id: 'demo-evt-04',
    seq: 3,
    occurredAt: DEMO_NOW - 4 * DAY_MS,
    entityId: 'demo-subscription-aetherstream',
    type: 'SubscriptionAdded',
    schemaVersion: 1,
    commandId: 'demo-command-04',
    payload: { name: 'AetherStream Ultra', amountCents: 1_800, cadence: 'monthly' },
  },
  {
    id: 'demo-evt-05',
    seq: 4,
    occurredAt: DEMO_NOW - 3 * DAY_MS,
    entityId: 'demo-subscription-dev-sandbox',
    type: 'SubscriptionAdded',
    schemaVersion: 1,
    commandId: 'demo-command-05',
    payload: { name: 'Unused Dev Sandbox', amountCents: 1_200, cadence: 'monthly' },
  },
  {
    id: 'demo-evt-06',
    seq: 5,
    occurredAt: DEMO_NOW - DAY_MS,
    entityId: 'demo-task-semester-notes',
    type: 'TaskCreated',
    schemaVersion: 1,
    commandId: 'demo-command-06',
    payload: { title: 'Review Semester Notes', importance: 2, dueAt: DEMO_NOW + 4 * DAY_MS },
  },
  {
    id: 'demo-evt-07',
    seq: 6,
    occurredAt: DEMO_NOW - 2 * HOUR_MS,
    entityId: 'demo-expense-takeout-supplies',
    type: 'ExpenseAdded',
    schemaVersion: 1,
    commandId: 'demo-command-07',
    payload: { amountCents: 14_500, label: 'Takeout and Supplies' },
  },
] satisfies readonly DomainEvent[];

/** A new, frozen copy of the seed on every call; each event is validated against the contract. */
export function createDemoSeed(): readonly DomainEvent[] {
  const events = demoEvents.map((event) => EventSchema.parse(event));
  for (const event of events) {
    Object.freeze(event.payload);
    Object.freeze(event);
  }
  return Object.freeze(events);
}

/**
 * Reset Demo World (O-9): a fresh store with the seed appended. No existing store is touched;
 * Start Empty World (E-13) is simply `createEngine(createInMemoryEventStore())`.
 */
export function resetDemo(): Engine {
  const store = createInMemoryEventStore();
  for (const event of createDemoSeed()) store.append(event);
  return createEngine(store);
}
