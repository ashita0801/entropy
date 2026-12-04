import { z } from 'zod';
import { BillSchema, CadenceSchema, CentsSchema, IdSchema, ImportanceSchema, LabelSchema, TimeSchema } from './commands';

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
    payload: z
      .strictObject({
        title: LabelSchema,
        importance: ImportanceSchema,
        dueAt: TimeSchema.optional(),
        bill: BillSchema.optional(),
      })
      .refine((payload) => payload.bill === undefined || payload.dueAt !== undefined, {
        message: 'A bill requires a due date.',
        path: ['bill'],
      }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskPriorityChanged'),
    payload: z.strictObject({ importance: ImportanceSchema }),
  }),
  z.strictObject({ ...eventBase, type: z.literal('TaskCompleted'), payload: empty }),
  // `consciousChoiceId` is present only for a release that completes a Conscious Choice; earlier
  // `TaskReleased` events with an empty payload remain valid.
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskReleased'),
    payload: z.strictObject({ consciousChoiceId: IdSchema.optional() }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskProtected'),
    payload: z.strictObject({ consciousChoiceId: IdSchema }),
  }),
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
  // Scheduling events (approved 2026-12-02). Each records the due date before and after, so
  // history can be reconstructed and a postponement can be undone exactly.
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskPostponed'),
    payload: z.strictObject({ previousDueAt: TimeSchema, newDueAt: TimeSchema }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskRescheduled'),
    payload: z.strictObject({ previousDueAt: TimeSchema.optional(), newDueAt: TimeSchema }),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskPostponementRestored'),
    payload: z.strictObject({ postponementEventId: IdSchema, restoredDueAt: TimeSchema }),
  }),
  // Focus sessions; `entityId` is the session ID. Duration is derived from these intervals.
  z.strictObject({
    ...eventBase,
    type: z.literal('FocusSessionStarted'),
    payload: z.strictObject({ taskId: IdSchema.optional() }),
  }),
  z.strictObject({ ...eventBase, type: z.literal('FocusSessionPaused'), payload: empty }),
  z.strictObject({ ...eventBase, type: z.literal('FocusSessionResumed'), payload: empty }),
  z.strictObject({ ...eventBase, type: z.literal('FocusSessionEnded'), payload: empty }),
  // Corrections and budget (approved 2026-12-02).
  z.strictObject({
    ...eventBase,
    type: z.literal('TaskRenamed'),
    payload: z.strictObject({ previousTitle: LabelSchema, title: LabelSchema }),
  }),
  // `entityId` is `MONTHLY_BUDGET_ID`.
  z.strictObject({
    ...eventBase,
    type: z.literal('MonthlyBudgetLimitSet'),
    payload: z.strictObject({ limitCents: CentsSchema, previousLimitCents: CentsSchema.optional() }),
  }),
  // `entityId` is the voided entry's ID. Reverses exactly `amountCents` of the target event.
  z.strictObject({
    ...eventBase,
    type: z.literal('LedgerEntryVoided'),
    payload: z.strictObject({
      targetEventId: IdSchema,
      kind: z.enum(['income', 'expense']),
      amountCents: CentsSchema,
    }),
  }),
]);

export type DomainEvent = z.infer<typeof EventSchema>;
export type EventType = DomainEvent['type'];
