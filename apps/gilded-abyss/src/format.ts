import type { DomainEvent } from '@entropy/contracts';

export function formatTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** Integer cents to "1234.50". No currency symbol yet (open decision O-2). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** An integer number of cents with thousands separators, for example 1800 -> "1,800". No currency is implied. */
export function formatCentsCount(cents: number): string {
  return String(cents).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A non-negative duration as whole days and hours, for example "4 days" or "1 day 6 hours". */
export function formatDuration(ms: number): string {
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (days === 0) return part(hours, 'hour');
  return hours === 0 ? part(days, 'day') : `${part(days, 'day')} ${part(hours, 'hour')}`;
}

/** Parses "12", "12.5" or "12.50" into integer cents; returns undefined for anything else. */
export function parseAmount(text: string): number | undefined {
  const match = /^\s*(\d{1,9})(?:\.(\d{1,2}))?\s*$/.exec(text);
  if (!match) return undefined;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * 100 + fraction;
}

/** Work-hours to one decimal place; the calculation itself keeps full precision. */
export function formatWorkHours(hours: number): string {
  return `${hours.toFixed(1)} work-hours`;
}

const formatDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Values in an Engine Lens explanation. */
export function formatLensValue(field: string, value: unknown): string {
  if (value === undefined || value === null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field === 'dueAt' && typeof value === 'number') return formatTime(value);
  if (field === 'focusedMs' && typeof value === 'number') return formatDuration(value);
  if (field.endsWith('Cents') && typeof value === 'number') return formatCents(value);
  return String(value);
}

export function describeEvent(event: DomainEvent): string {
  switch (event.type) {
    case 'TaskCreated':
      return `Task created: ${event.payload.title}${event.payload.bill ? ` (bill ${formatCents(event.payload.bill.amountCents)})` : ''}`;
    case 'TaskPriorityChanged':
      return 'Task importance changed';
    case 'TaskCompleted':
      return 'Task completed';
    case 'TaskReleased':
      return event.payload.consciousChoiceId ? 'Commitment released (Conscious Choice)' : 'Task released';
    case 'TaskProtected':
      return 'Commitment protected with a gold seal (Conscious Choice)';
    case 'TaskPostponed':
      return `Task postponed to ${formatDate(event.payload.newDueAt)}`;
    case 'TaskRescheduled':
      return `Task rescheduled to ${formatDate(event.payload.newDueAt)}`;
    case 'TaskPostponementRestored':
      return `Postponement undone; due ${formatDate(event.payload.restoredDueAt)} again`;
    case 'FocusSessionStarted':
    case 'FocusSessionPaused':
    case 'FocusSessionResumed':
    case 'FocusSessionEnded':
      return `Focus session ${event.type.replace('FocusSession', '').toLowerCase()}`;
    case 'IncomeAdded':
      return `Income recorded: ${event.payload.label}, ${formatCents(event.payload.amountCents)}`;
    case 'ExpenseAdded':
      return `Expense recorded: ${event.payload.label}, ${formatCents(event.payload.amountCents)}`;
    case 'SubscriptionAdded':
      return `Subscription added: ${event.payload.name}, ${formatCents(event.payload.amountCents)} monthly`;
    case 'SubscriptionCancelled':
      return 'Subscription cancelled';
    case 'TaskRenamed':
      return `Task renamed to "${event.payload.title}"`;
    case 'MonthlyBudgetLimitSet':
      return `Monthly budget limit set to ${formatCents(event.payload.limitCents)}`;
    case 'LedgerEntryVoided':
      return `${event.payload.kind === 'income' ? 'Income' : 'Expense'} entry voided: reverses ${formatCents(event.payload.amountCents)}`;
  }
}
