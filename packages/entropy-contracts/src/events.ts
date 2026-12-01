import { z } from 'zod';
import { CadenceSchema, CentsSchema, IdSchema, ImportanceSchema, LabelSchema, TimeSchema } from './commands';

export const EVENT_SCHEMA_VERSION = 1;

const eventBase = {
  id: IdSchema,
  /** Position in the log, assigned on append. */
  seq: z.number().int().nonnegative(),
  occurredAt: TimeSchema,
  entityId: IdSchema,
  schemaVersion: z.literal(EVENT_SCHEMA_VERSION),
  commandId: IdSchema,
};

const empty = z.strictObject({});

export const EventSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskCreated'),
    payload: z.strictObject({ title: LabelSchema, importance: ImportanceSchema, dueAt: TimeSchema.optional() }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskPriorityChanged'),
    payload: z.strictObject({ importance: ImportanceSchema }),
  }),
  z.strictObject({ ...eventBase, type: z.literal('TaskCompleted'), payload: empty }),
  z.strictObject({ ...eventBase, type: z.literal('TaskReleased'), payload: empty }),
  z.strictObject({
    ...eventBase,
    type: z.literal('IncomeAdded'),
    payload: z.strictObject({ amountCents: CentsSchema, label: LabelSchema }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('ExpenseAdded'),
    payload: z.strictObject({ amountCents: CentsSchema, label: LabelSchema }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('SubscriptionAdded'),
    payload: z.strictObject({ name: LabelSchema, amountCents: CentsSchema, cadence: CadenceSchema }),
  }),
  z.strictObject({ ...eventBase, type: z.literal('SubscriptionCancelled'), payload: empty }),
]);

export type DomainEvent = z.infer<typeof EventSchema>;
export type EventType = DomainEvent['type'];
