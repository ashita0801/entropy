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

const commandBase = { commandId: IdSchema, issuedAt: TimeSchema };

export const CreateTaskSchema = z.strictObject({
  ...commandBase,
  type: z.literal('CreateTask'),
  taskId: IdSchema,
  title: LabelSchema,
  importance: ImportanceSchema,
  dueAt: TimeSchema.optional(),
});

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
  AddIncomeSchema,
  AddExpenseSchema,
  AddSubscriptionSchema,
  CancelSubscriptionSchema,
]);

export type Importance = z.infer<typeof ImportanceSchema>;
export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command['type'];
