/**
 * Hand of Time catch logic, pure and deterministic so recorded landmark sequences can replay it
 * without a camera. It only names a Drifter (by task ID); it never issues a command. The app opens
 * the same choice panel as a click, and only a choice made there changes the task.
 *
 * - Open hand: points at the nearest Drifter (the pointed card is frozen while pinching).
 * - Pinch: holds the pointed Drifter.
 * - Pinch to open hand: a catch of the held Drifter, if it is still a Drifter.
 * - Pinch to no hand (tracking lost long enough to clear the debounced state): the hold is
 *   cancelled; nothing is caught.
 */
import type { PinchState } from './spike/pinch';

export interface CatchFrame {
  readonly state: PinchState;
  /** Palm position in viewport pixels, or undefined when no hand is tracked this frame. */
  readonly point: { readonly x: number; readonly y: number } | undefined;
}

export interface CatchStep {
  readonly pointed: string | undefined;
  readonly held: string | undefined;
  /** Set on the single frame where a held Drifter is released by opening the hand. */
  readonly caught: string | undefined;
}

export interface CatchController {
  step(frame: CatchFrame, drifterIds: readonly string[]): CatchStep;
}

export function createCatchController(nearest: (point: { x: number; y: number }) => string | undefined): CatchController {
  let previous: PinchState = 'none';
  let pointed: string | undefined;
  let held: string | undefined;
  return {
    step({ state, point }, drifterIds) {
      if (!point) pointed = undefined;
      else if (drifterIds.length > 0 && previous !== 'pinch') pointed = nearest(point);
      if (pointed !== undefined && !drifterIds.includes(pointed)) pointed = undefined;
      let caught: string | undefined;
      if (previous !== 'pinch' && state === 'pinch') held = pointed;
      if (previous === 'pinch' && state !== 'pinch') {
        if (state === 'open' && held !== undefined && drifterIds.includes(held)) caught = held;
        held = undefined;
      }
      previous = state;
      return { pointed, held, caught };
    },
  };
}
