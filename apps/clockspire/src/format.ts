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

export function describeEvent(event: DomainEvent): string {
  switch (event.type) {
    case 'TaskCreated':
      return `Task created: ${event.payload.title} (${IMPORTANCE_LABELS[event.payload.importance]})`;
    case 'TaskPriorityChanged':
      return `Importance changed to ${IMPORTANCE_LABELS[event.payload.importance]}`;
    case 'TaskCompleted':
      return 'Task completed';
    case 'TaskReleased':
      return 'Task released';
    default:
      return event.type;
  }
}
