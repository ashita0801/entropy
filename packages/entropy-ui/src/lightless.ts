/**
 * The Lightless Hour (enhancement pack F5): pure, testable rules for the playful dark mode.
 * Presentation only. Nothing here touches the event log or domain state.
 */
import { commitmentCoverageMonths, type WorldState } from '@entropy/core';

/** Hold the pointer (or a finger) down on the flame, without moving, for this long to exit. */
export const HOLD_EXIT_MS = 2_000;
/** Movement allowed while holding, in CSS pixels. */
export const HOLD_TOLERANCE_PX = 12;
/** Escalating hints: the flame leans to the exit, then a caption, then a plain button. */
// Owner (2026-12-04): no hints in the first minute and a half.
export const HINT_TIMES_MS = Object.freeze({ lean: 90_000, caption: 180_000, button: 300_000 } as const);
/** Owner (2026-12-04): the hidden ear trumpet shows itself at the old 4-minute mark; the plain way out
 *  waits one minute more (5 minutes), so a lost visitor first gets one more thing to find. */
export const TRUMPET_REVEAL_MS = 240_000;

export type HintStage = 0 | 1 | 2 | 3;

/** With reduced motion (or reduced contrast) the plain exit is shown at once. */
export function hintStage(elapsedMs: number, reduced: boolean): HintStage {
  if (reduced) return 3;
  return elapsedMs >= HINT_TIMES_MS.button ? 3 : elapsedMs >= HINT_TIMES_MS.caption ? 2 : elapsedMs >= HINT_TIMES_MS.lean ? 1 : 0;
}

export interface HoldDetector {
  /** Pointer pressed on the flame. */
  down(x: number, y: number, at: number): void;
  /** Pointer moved; moving too far cancels the hold. */
  move(x: number, y: number): void;
  up(): void;
  /** True once the hold has lasted `HOLD_EXIT_MS` without moving. */
  done(at: number): boolean;
}

export function createHoldDetector(holdMs = HOLD_EXIT_MS, tolerance = HOLD_TOLERANCE_PX): HoldDetector {
  let start: { x: number; y: number; at: number } | undefined;
  return {
    down(x, y, at) {
      start = { x, y, at };
    },
    move(x, y) {
      if (start && Math.hypot(x - start.x, y - start.y) > tolerance) start = undefined;
    },
    up() {
      start = undefined;
    },
    done(at) {
      return start !== undefined && at - start.at >= holdMs;
    },
  };
}

export interface Decoy {
  readonly id: 'return-button' | 'light-switch' | 'wick';
  readonly label: string;
  /** What visibly happens (static, no flashing). */
  readonly effect: 'crumbles' | 'snaps' | 'gutters';
  readonly taunt: string;
  /** Position in the dark, percent of the viewport. */
  readonly x: number;
  readonly y: number;
}

/** Decoy exits. None of them exits. Taunt wording is a placeholder for the owner's script. */
export const DECOYS: readonly Decoy[] = Object.freeze([
  { id: 'return-button', label: 'Return to light', effect: 'crumbles', taunt: 'Tick: "That door was painted on. Try again."', x: 78, y: 82 },
  { id: 'light-switch', label: 'Light switch', effect: 'snaps', taunt: 'The Null: "Switches belong to the living hours."', x: 12, y: 30 },
  { id: 'wick', label: 'A spare wick', effect: 'gutters', taunt: 'Nyxara: "Another flame will not save you. Only yours."', x: 64, y: 18 },
]);

/** Clues pointing at the real exit, repeated in the whispers. */
export const CLUES = Object.freeze(['The flame is the door.', 'What you carry, you can also let go.', 'Hold your light still, and let it rest.']);

export interface Reveal {
  readonly id: string;
  readonly text: string;
}

/**
 * What the candle light reveals: real, neglected things at `state.asOf`.
 * Clockspire: tasks that slipped (overdue or postponed). Gilded Abyss: leaking and active contracts,
 * and the recorded commitment coverage.
 */
export function lightlessReveals(state: WorldState, realm: 'clockspire' | 'gilded-abyss', formatCents: (c: number) => string): Reveal[] {
  const reveals: Reveal[] = [];
  if (realm === 'clockspire') {
    for (const t of state.tasks) {
      if (t.status !== 'active' || (!t.overdue && t.postponementCount === 0)) continue;
      const why = [t.overdue ? 'overdue' : '', t.postponementCount > 0 ? `postponed ${t.postponementCount} time${t.postponementCount === 1 ? '' : 's'}` : '']
        .filter(Boolean)
        .join(', ');
      reveals.push({ id: t.id, text: `"${t.title}" waits in the dark (${why}).` });
    }
  } else {
    for (const s of state.budget.subscriptions) {
      if (s.status !== 'active') continue;
      reveals.push({
        id: s.id,
        text: s.isLeak ? `"${s.name}" drains ${formatCents(s.amountCents)} a month, unreviewed.` : `"${s.name}" binds you for ${formatCents(s.amountCents)} every month.`,
      });
    }
    const coverage = commitmentCoverageMonths(state);
    if (coverage !== null) reveals.push({ id: 'coverage', text: `Your recorded balance covers ${coverage.toFixed(1)} months of contracts. Then what?` });
  }
  return reveals.length > 0 ? reveals : [{ id: 'none', text: 'Nothing hides here. Yet.' }];
}

/** Spread positions (percent) for reveals, deterministic, clear of the decoys. */
export function revealPosition(index: number): { x: number; y: number } {
  const spots = [
    [28, 58],
    [52, 38],
    [40, 76],
    [84, 46],
    [18, 70],
    [60, 64],
    [34, 22],
    [88, 20],
  ] as const;
  const [x, y] = spots[index % spots.length]!;
  return { x, y };
}
