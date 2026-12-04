import type { DomainEvent, Importance } from '@entropy/contracts';

/** Placeholder labels for the 1 to 3 importance scale (open decision O-1). */
export const IMPORTANCE_LABELS: Record<Importance, string> = { 1: 'Low', 2: 'Medium', 3: 'High' };

export function formatTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** A due date from `<input type="date">` is stored as the end of that day in UTC (open decision O-8). */
export function dueAtFromDateInput(value: string): number | undefined {
  if (value === '') return undefined;
  const ms = Date.parse(`${value}T23:59:59.999Z`);
  return Number.isNaN(ms) ? undefined : ms;
}

/** Integer cents as a plain decimal amount. No currency symbol is invented (currency selector excluded). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Work-hours to one decimal place; the calculation itself keeps full precision. */
export function formatWorkHours(hours: number): string {
  return `${hours.toFixed(1)} work-hours`;
}

/** Parses "12" or "12.50" into integer cents; undefined for anything else. */
export function parseAmount(value: string): number | undefined {
  const match = /^\s*(\d{1,9})(?:\.(\d{1,2}))?\s*$/.exec(value);
  if (!match) return undefined;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 ? cents : undefined;
}

export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** Values in an Engine Lens explanation. */
export function formatLensValue(field: string, value: unknown): string {
  if (value === undefined || value === null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field === 'dueAt' && typeof value === 'number') return formatTime(value);
  if (field === 'importance' && typeof value === 'number') return IMPORTANCE_LABELS[value as Importance] ?? String(value);
  if (field === 'focusedMs' && typeof value === 'number') return formatDuration(value);
  if (field.endsWith('Cents') && typeof value === 'number') return formatCents(value);
  return String(value);
}

export function describeEvent(event: DomainEvent): string {
  switch (event.type) {
    case 'TaskCreated':
      return `Task created: ${event.payload.title} (${IMPORTANCE_LABELS[event.payload.importance]})`;
    case 'TaskPriorityChanged':
      return `Importance changed to ${IMPORTANCE_LABELS[event.payload.importance]}`;
    case 'TaskCompleted':
      return 'Task completed';
    case 'TaskReleased':
      return event.payload.consciousChoiceId ? 'Commitment released (Conscious Choice)' : 'Task released';
    case 'TaskPostponed':
      return `Task postponed from ${formatDate(event.payload.previousDueAt)} to ${formatDate(event.payload.newDueAt)}`;
    case 'TaskRescheduled':
      return `Task rescheduled to ${formatDate(event.payload.newDueAt)}`;
    case 'TaskPostponementRestored':
      return `Postponement undone; due ${formatDate(event.payload.restoredDueAt)} again`;
    case 'TaskProtected':
      return 'Commitment protected with a gold seal (Conscious Choice)';
    case 'FocusSessionStarted':
      return 'Focus session started';
    case 'FocusSessionPaused':
      return 'Focus session paused';
    case 'FocusSessionResumed':
      return 'Focus session resumed';
    case 'FocusSessionEnded':
      return 'Focus session ended';
    // Shared history: money events recorded in Gilded Abyss also appear here.
    case 'IncomeAdded':
      return `Income recorded: ${event.payload.label}, ${formatCents(event.payload.amountCents)}`;
    case 'ExpenseAdded':
      return `Expense recorded: ${event.payload.label}, ${formatCents(event.payload.amountCents)}`;
    case 'SubscriptionAdded':
      return `Subscription added: ${event.payload.name}, ${formatCents(event.payload.amountCents)} monthly`;
    case 'SubscriptionCancelled':
      return 'Subscription cancelled';
    case 'TaskRenamed':
      return `Task renamed from "${event.payload.previousTitle}" to "${event.payload.title}"`;
    case 'MonthlyBudgetLimitSet':
      return `Monthly budget limit set to ${formatCents(event.payload.limitCents)}`;
    case 'LedgerEntryVoided':
      return `${event.payload.kind === 'income' ? 'Income' : 'Expense'} entry voided: reverses ${formatCents(event.payload.amountCents)}`;
  }
}
