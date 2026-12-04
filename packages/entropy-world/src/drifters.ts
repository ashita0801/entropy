/**
 * Drifters: manifestations of postponed tasks (owner directive, 2026-12-02).
 *
 * A Drifter is an active task with at least one effective postponement. Each Drifter is bound to
 * its task by the stable `taskId`, never by position. Released and completed tasks are not
 * Drifters. Catching a Drifter is presentation only; the only way to change a task is a command
 * built here and submitted, and accepted, by the engine.
 */
import type { Command } from '@entropy/contracts';
import type { WorldState } from '@entropy/core';

export type DrifterAction = 'restore' | 'reschedule' | 'release';

export interface DrifterCue {
  readonly taskId: string;
  readonly title: string;
  readonly dueAt: number | undefined;
  readonly overdue: boolean;
  readonly postponementCount: number;
  /** The postponement Restore would undo; undefined when a later reschedule superseded it. */
  readonly restorablePostponementId: string | undefined;
  /** Actions the current state supports. */
  readonly actions: readonly DrifterAction[];
}

/** Drifters in the state's task order. Pure. */
export function selectDrifters(state: WorldState): readonly DrifterCue[] {
  return state.tasks
    .filter((task) => task.status === 'active' && task.postponementCount > 0)
    .map((task) => ({
      taskId: task.id,
      title: task.title,
      dueAt: task.dueAt,
      overdue: task.overdue,
      postponementCount: task.postponementCount,
      restorablePostponementId: task.restorablePostponementId,
      actions: task.restorablePostponementId === undefined
        ? (['reschedule', 'release'] as const)
        : (['restore', 'reschedule', 'release'] as const),
    }));
}

export interface DrifterCommandInput {
  readonly commandId: string;
  readonly issuedAt: number;
  /** Required for `reschedule`: the user-selected due date. Never invented here. */
  readonly dueAt?: number;
}

/**
 * The command for a confirmed Drifter action, or a reason it cannot be built. Building a command
 * changes nothing; the caller submits it and reacts only to an `accepted` result.
 */
export function drifterActionCommand(
  drifter: DrifterCue,
  action: DrifterAction,
  input: DrifterCommandInput,
): { readonly ok: true; readonly command: Command } | { readonly ok: false; readonly reason: string } {
  const base = { commandId: input.commandId, issuedAt: input.issuedAt, taskId: drifter.taskId };
  if (!drifter.actions.includes(action)) {
    return { ok: false, reason: `"${action}" is not available for "${drifter.title}".` };
  }
  switch (action) {
    case 'restore':
      return {
        ok: true,
        command: { ...base, type: 'RestoreTaskPostponement', postponementEventId: drifter.restorablePostponementId! },
      };
    case 'reschedule':
      if (input.dueAt === undefined) return { ok: false, reason: 'Choose a new due date to reschedule.' };
      return { ok: true, command: { ...base, type: 'RescheduleTask', dueAt: input.dueAt } };
    case 'release':
      return { ok: true, command: { ...base, type: 'ReleaseTask' } };
  }
}
