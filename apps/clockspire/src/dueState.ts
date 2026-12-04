import type { TaskView } from '@entropy/core';
import { TICK_DUE_SOON_HORIZON_MS } from '@entropy/world';

export type DueState = 'overdue' | 'due-now' | 'due-soon' | 'upcoming' | 'unscheduled';

/** Directive 3.5 boundaries, against the supplied `asOf`. Importance is separate. */
export function dueState(task: TaskView, asOf: number, horizonMs = TICK_DUE_SOON_HORIZON_MS): DueState {
  if (task.dueAt === undefined) return 'unscheduled';
  if (asOf > task.dueAt) return 'overdue';
  if (asOf === task.dueAt) return 'due-now';
  return task.dueAt - asOf <= horizonMs ? 'due-soon' : 'upcoming';
}

export const DUE_LABEL: Record<DueState, string> = {
  overdue: 'Overdue',
  'due-now': 'Due now',
  'due-soon': 'Due within 24 hours',
  upcoming: 'Upcoming',
  unscheduled: 'No due date',
};
