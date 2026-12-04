/**
 * Turn the days with one finger (owner, 2026-12-04): the palm swipe was hard to aim and gave no sign
 * of life. Three dots stand across the screen, left, centre and right. Touch the centre dot with your
 * index fingertip, then draw a line to the right dot for one day forward, or to the left dot for one
 * day back. Pure and deterministic (screen points in, events out), so it is tested without a camera.
 * A view intent only: it never issues a command or appends an event.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the three dots stand, as fractions of the screen, and how near counts as touching. */
export interface DotLayout {
  readonly left: Point;
  readonly centre: Point;
  readonly right: Point;
  /** Touch radius, as a fraction of the screen's shorter side. */
  readonly radius: number;
}

export const DOT_LAYOUT: DotLayout = Object.freeze({
  // Owner: the side dots were too far to reach comfortably; closer now (the track line in finger.css matches).
  left: Object.freeze({ x: 0.34, y: 0.5 }),
  centre: Object.freeze({ x: 0.5, y: 0.5 }),
  right: Object.freeze({ x: 0.66, y: 0.5 }),
  radius: 0.08,
});

/** After touching the centre, the line must reach a side dot within this time. */
export const ARM_TIMEOUT_MS = 4000;

export type FingerPhase = 'searching' | 'armed' | 'done';
export type FingerDirection = 'back' | 'forward';
export type DotName = 'left' | 'centre' | 'right';

export interface FingerStep {
  readonly phase: FingerPhase;
  /** The line drawn since the centre was touched (screen fractions). */
  readonly trail: readonly Point[];
  /** Set on the one frame a line reaches a side dot. */
  readonly direction?: FingerDirection;
  /** Which dot the finger is on right now, for highlighting. */
  readonly over?: DotName | undefined;
}

export interface FingerPath {
  /**
   * Feed the fingertip (screen fractions, already mirrored) or undefined when no hand is seen.
   * `width` and `height` are the screen size in pixels, so "near a dot" is a real round distance.
   */
  update(tip: Point | undefined, at: number, width: number, height: number): FingerStep;
  reset(): void;
}

export function createFingerPath(layout: DotLayout = DOT_LAYOUT): FingerPath {
  let phase: FingerPhase = 'searching';
  let trail: Point[] = [];
  let armedAt = 0;
  const timedOut = (at: number) => phase === 'armed' && at - armedAt > ARM_TIMEOUT_MS;
  return {
    update(tip, at, width, height) {
      if (timedOut(at)) {
        phase = 'searching';
        trail = [];
      }
      // A blurred frame without a hand does not cancel a line in progress; only the timeout does.
      if (!tip) return { phase, trail };
      const reach = layout.radius * Math.min(width, height);
      const on = (p: Point) => Math.hypot((tip.x - p.x) * width, (tip.y - p.y) * height) <= reach;
      const over: DotName | undefined = on(layout.centre) ? 'centre' : on(layout.left) ? 'left' : on(layout.right) ? 'right' : undefined;
      if (phase === 'done') {
        // Leave the side dot before the next line can start.
        if (over !== 'left' && over !== 'right') phase = 'searching';
        if (phase === 'done') return { phase, trail: [], over };
      }
      if (phase === 'searching') {
        if (over === 'centre') {
          phase = 'armed';
          armedAt = at;
          trail = [tip];
        }
        return { phase, trail, over };
      }
      trail.push(tip);
      if (trail.length > 160) trail = trail.slice(-160);
      if (over === 'left' || over === 'right') {
        const line = trail;
        phase = 'done';
        trail = [];
        return { phase, trail: line, over, direction: over === 'right' ? 'forward' : 'back' };
      }
      return { phase, trail, over };
    },
    reset() {
      phase = 'searching';
      trail = [];
    },
  };
}

/** Fingertip (MediaPipe landmark 8, index finger tip), mirrored like the view. */
export function fingertip(landmarks: readonly { x: number; y: number }[] | undefined): Point | undefined {
  const tip = landmarks?.[8];
  return tip ? { x: 1 - tip.x, y: tip.y } : undefined;
}
