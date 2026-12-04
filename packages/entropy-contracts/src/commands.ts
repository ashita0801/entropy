import { z } from 'zod';

/** Identifier supplied by the caller (task, entry, subscription or command ID). */
export const IdSchema = z.string().min(1).max(100);
/** Largest epoch millisecond a JavaScript `Date` can represent (ECMAScript TimeClip limit). */
export const MAX_TIME_MS = 8_640_000_000_000_000;
/**
 * Logical time in epoch milliseconds: an integer from 0 to `MAX_TIME_MS` inclusive, so every accepted
 * value is a valid `Date`. Supplied by the caller; core never reads a clock.
 */
export const TimeSchema = z.number().int().min(0).max(MAX_TIME_MS);
/** Short human-readable text, trimmed. */
export const LabelSchema = z.string().trim().min(1).max(120);
/** Money as a positive integer number of cents (handbook s8.5). */
export const CentsSchema = z.number().int().positive();
/** Task importance. The scale is a placeholder pending owner decision O-1. */
export const ImportanceSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export const CadenceSchema = z.literal('monthly');
/**
 * Optional bill metadata on a task (Option B, contract approved 2026-12-02). A bill is always
 * explicit, never inferred from a title. Its amount is immutable in the MVP. A bill requires the
 * task's `dueAt`. Completing a billed task does not record a payment.
 */
export const BillSchema = z.strictObject({ amountCents: CentsSchema });

const commandBase = { commandId: IdSchema, issuedAt: TimeSchema };

export const CreateTaskSchema = z
  .strictObject({
    ...commandBase,
    type: z.literal('CreateTask'),
    taskId: IdSchema,
    title: LabelSchema,
    importance: ImportanceSchema,
    dueAt: TimeSchema.optional(),
    bill: BillSchema.optional(),
  })
  .refine((command) => command.bill === undefined || command.dueAt !== undefined, {
    message: 'A bill requires a due date.',
    path: ['bill'],
  });

/** Postpone by the default one day (approved 2026-12-02). The engine computes the new due date. */
export const PostponeTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('PostponeTask'),
  taskId: IdSchema,
});

/** A new user-selected due date. A scheduling decision, not an undo. */
export const RescheduleTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('RescheduleTask'),
  taskId: IdSchema,
  dueAt: TimeSchema,
});

/** Undo one postponement, identified by the `id` of its `TaskPostponed` event. */
export const RestoreTaskPostponementSchema = z.strictObject({
  ...commandBase,
  type: z.literal('RestoreTaskPostponement'),
  taskId: IdSchema,
  postponementEventId: IdSchema,
});

export const StartFocusSessionSchema = z.strictObject({
  ...commandBase,
  type: z.literal('StartFocusSession'),
  sessionId: IdSchema,
  taskId: IdSchema.optional(),
});

const focusTransition = <T extends 'PauseFocusSession' | 'ResumeFocusSession' | 'EndFocusSession'>(type: T) =>
  z.strictObject({ ...commandBase, type: z.literal(type), sessionId: IdSchema });

export const PauseFocusSessionSchema = focusTransition('PauseFocusSession');
export const ResumeFocusSessionSchema = focusTransition('ResumeFocusSession');
export const EndFocusSessionSchema = focusTransition('EndFocusSession');

export const ChangeTaskPrioritySchema = z.strictObject({
  ...commandBase,
  type: z.literal('ChangeTaskPriority'),
  taskId: IdSchema,
  importance: ImportanceSchema,
});

export const CompleteTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('CompleteTask'),
  taskId: IdSchema,
});

export const ReleaseTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('ReleaseTask'),
  taskId: IdSchema,
  /** Set only when the release completes a Conscious Choice (Tier 4, approved 2026-12-02). */
  consciousChoiceId: IdSchema.optional(),
});

/**
 * Conscious Choice, act I (Tier 4, approved 2026-12-02): mark an active task with a gold seal.
 * A record of intention, not a lock: due date, importance, completion and money are unchanged.
 */
export const ProtectTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('ProtectTask'),
  taskId: IdSchema,
  consciousChoiceId: IdSchema,
});

/** Rename an active task (approved 2026-12-02). History keeps the previous title in the event. */
export const RenameTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('RenameTask'),
  taskId: IdSchema,
  title: LabelSchema,
});

/** Entity ID of the world's single monthly budget. */
export const MONTHLY_BUDGET_ID = 'monthly-budget';

/**
 * Set the monthly budget limit (approved 2026-12-02). The limit is compared against recorded
 * expenses in the current UTC calendar month plus active monthly subscription commitments, shown
 * as two separate sub-totals. Subscriptions are never recorded as expenses.
 */
export const SetMonthlyBudgetLimitSchema = z.strictObject({
  ...commandBase,
  type: z.literal('SetMonthlyBudgetLimit'),
  limitCents: CentsSchema,
});

/**
 * Correct a mistaken income or expense entry (approved 2026-12-02): an append-only void that
 * references the original event and reverses its exact amount. No event is edited or deleted.
 */
export const VoidLedgerEntrySchema = z.strictObject({
  ...commandBase,
  type: z.literal('VoidLedgerEntry'),
  targetEventId: IdSchema,
});

export const AddIncomeSchema = z.strictObject({
  ...commandBase,
  type: z.literal('AddIncome'),
  entryId: IdSchema,
  amountCents: CentsSchema,
  label: LabelSchema,
});

export const AddExpenseSchema = z.strictObject({
  ...commandBase,
  type: z.literal('AddExpense'),
  entryId: IdSchema,
  amountCents: CentsSchema,
  label: LabelSchema,
});

export const AddSubscriptionSchema = z.strictObject({
  ...commandBase,
  type: z.literal('AddSubscription'),
  subscriptionId: IdSchema,
  name: LabelSchema,
  amountCents: CentsSchema,
  cadence: CadenceSchema,
});

export const CancelSubscriptionSchema = z.strictObject({
  ...commandBase,
  type: z.literal('CancelSubscription'),
  subscriptionId: IdSchema,
});

export const CommandSchema = z.discriminatedUnion('type', [
  CreateTaskSchema,
  ChangeTaskPrioritySchema,
  CompleteTaskSchema,
  ReleaseTaskSchema,
  ProtectTaskSchema,
  AddIncomeSchema,
  AddExpenseSchema,
  AddSubscriptionSchema,
  CancelSubscriptionSchema,
  PostponeTaskSchema,
  RescheduleTaskSchema,
  RestoreTaskPostponementSchema,
  StartFocusSessionSchema,
  PauseFocusSessionSchema,
  ResumeFocusSessionSchema,
  EndFocusSessionSchema,
  RenameTaskSchema,
  SetMonthlyBudgetLimitSchema,
  VoidLedgerEntrySchema,
]);

/**
 * What a browser repository receives: a command plus the world and generation the caller's view
 * was built from (approved 2026-12-02). The repository rejects the command as `stale-generation`
 * unless `generationId` is the active generation. Core's `Engine.submit` takes the bare command.
 */
export const CommandEnvelopeSchema = z.strictObject({
  worldId: IdSchema,
  generationId: IdSchema,
  command: CommandSchema,
});

export type CommandEnvelope = z.infer<typeof CommandEnvelopeSchema>;
export type Importance = z.infer<typeof ImportanceSchema>;
export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command['type'];
