/**
 * Swipe to scrub time (enhancement pack F4). Pure and deterministic, so recorded or synthetic
 * landmark sequences can replay it without a camera.
 *
 * An open-palm sideways swipe gives one view intent: turn the Observatory one step back or forward.
 * It never issues a domain command and never appends an event. A pinch anywhere in the movement,
 * slow drift, mostly vertical motion or losing the hand gives nothing; a cooldown makes one
 * physical swipe one step.
 *
 * Every threshold below is PROPOSED, UNMEASURED (D-09, D-18). Tune them only from a recorded
 * device trial (docs/DEVICE_TRIAL.md).
 */

export interface SwipeSettings {
  /** Horizontal travel needed, in hand sizes (wrist to middle knuckle). */
  readonly minDistance: number;
  /** The movement must fit in this window. */
  readonly maxDurationMs: number;
  /** Average horizontal speed needed, in hand sizes per second. */
  readonly minVelocity: number;
  /** Largest allowed |vertical| / |horizontal| ratio. */
  readonly directionTolerance: number;
  /** After a swipe, ignore movement for this long. */
  readonly cooldownMs: number;
  /** The last frames must all move the same way. */
  readonly confirmationFrames: number;
}

/** Proposed, unmeasured starting values. */
export const DEFAULT_SWIPE_SETTINGS: SwipeSettings = Object.freeze({
  minDistance: 1.2,
  maxDurationMs: 450,
  minVelocity: 3,
  directionTolerance: 0.6,
  cooldownMs: 800,
  confirmationFrames: 3,
});

/**
 * The Observatory's own swipe (owner report 2026-12-04: the defaults did not register a real sweep).
 * About one hand's width of sideways travel within 0.8 s, gentler direction and confirmation rules.
 * Still a view intent only. The Drifter Grounds keep DEFAULT_SWIPE_SETTINGS.
 */
export const OBSERVATORY_SWIPE_SETTINGS: SwipeSettings = Object.freeze({
  // Second tuning from the owner's webcam video (2026-12-04 14:15): the hand was tracked, but a calm
  // sweep took about a second and covered under a hand's width of the frame, so nothing fired.
  minDistance: 0.6,
  maxDurationMs: 1200,
  minVelocity: 0.6,
  directionTolerance: 1.2,
  cooldownMs: 1000,
  confirmationFrames: 1,
});

/** One processed camera frame. `x` and `y` are normalised screen coordinates (already mirrored). */
export interface PalmSample {
  readonly x: number;
  readonly y: number;
  /** Wrist to middle knuckle, in the same normalised units. */
  readonly handSize: number;
  readonly pinching: boolean;
  readonly at: number;
}

export type SwipeDirection = 'back' | 'forward';

export interface SwipeTracker {
  /** Feed one frame, or undefined when no hand is tracked. Returns a direction on the frame a swipe completes. */
  update(sample: PalmSample | undefined): SwipeDirection | undefined;
}

export function createSwipeTracker(settings: SwipeSettings = DEFAULT_SWIPE_SETTINGS): SwipeTracker {
  let window: PalmSample[] = [];
  let quietUntil = -Infinity;
  return {
    update(sample) {
      // Tracking loss cancels any movement in progress.
      if (!sample || sample.handSize <= 0) {
        window = [];
        return undefined;
      }
      if (sample.at < quietUntil) {
        window = [];
        return undefined;
      }
      // A pinch is catching, never scrubbing.
      if (sample.pinching) {
        window = [];
        return undefined;
      }
      window.push(sample);
      window = window.filter((s) => sample.at - s.at <= settings.maxDurationMs);
      if (window.length < settings.confirmationFrames + 1) return undefined;
      const first = window[0]!;
      const size = window.reduce((sum, s) => sum + s.handSize, 0) / window.length;
      const dx = (sample.x - first.x) / size;
      const dy = (sample.y - first.y) / size;
      const seconds = Math.max(1, sample.at - first.at) / 1000;
      if (Math.abs(dx) < settings.minDistance) return undefined;
      if (Math.abs(dy) > settings.directionTolerance * Math.abs(dx)) return undefined;
      if (Math.abs(dx) / seconds < settings.minVelocity) return undefined;
      const sign = Math.sign(dx);
      const recent = window.slice(-settings.confirmationFrames - 1);
      for (let i = 1; i < recent.length; i += 1) {
        if (Math.sign(recent[i]!.x - recent[i - 1]!.x) !== sign) return undefined;
      }
      window = [];
      quietUntil = sample.at + settings.cooldownMs;
      return sign > 0 ? 'forward' : 'back';
    },
  };
}

/** One swipe moves the viewed time by one day. */
export const SCRUB_STEP_MS = 24 * 60 * 60 * 1000;

/** A typed view intent: change what is shown, never what is recorded. */
export interface ScrubIntent {
  readonly kind: 'scrub';
  readonly deltaMs: number;
  /** 'test': the non-camera ScrubTester buttons. */
  readonly source: 'gesture' | 'slider' | 'test';
}

export const scrubIntent = (direction: SwipeDirection, source: ScrubIntent['source'] = 'gesture'): ScrubIntent => ({
  kind: 'scrub',
  deltaMs: direction === 'forward' ? SCRUB_STEP_MS : -SCRUB_STEP_MS,
  source,
});

/**
 * The viewed time after a scrub, clamped to the Observatory range (`pastMs` back, `futureMs` ahead).
 * Returns undefined when it lands on now, which is the live view (commands enabled).
 */
export function scrubTarget(viewAt: number | undefined, now: number, intent: ScrubIntent, pastMs: number, futureMs: number): number | undefined {
  const next = Math.min(now + futureMs, Math.max(now - pastMs, (viewAt ?? now) + intent.deltaMs));
  return next === now ? undefined : next;
}

/** Palm sample from MediaPipe hand landmarks (0 wrist, 9 middle knuckle), mirrored like the view. */
export function palmSample(landmarks: readonly { x: number; y: number }[] | undefined, pinching: boolean, at: number): PalmSample | undefined {
  const wrist = landmarks?.[0];
  const palm = landmarks?.[9];
  if (!wrist || !palm) return undefined;
  return { x: 1 - palm.x, y: palm.y, handSize: Math.hypot(palm.x - wrist.x, palm.y - wrist.y), pinching, at };
}
