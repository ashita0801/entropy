/**
 * Pinch detection for the camera spike: smoothing, hysteresis and frame-count debounce.
 * Pure and deterministic so it can later be driven by a landmark replay harness.
 * Landmark indices follow MediaPipe Hands: 0 wrist, 4 thumb tip, 8 index tip, 9 middle MCP.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
}

export interface PinchSettings {
  /** Pinch starts when the smoothed ratio drops below this. */
  readonly enterRatio: number;
  /** Pinch ends when the smoothed ratio rises above this. Must be greater than `enterRatio`. */
  readonly exitRatio: number;
  /** Consecutive frames a change must hold before it is reported. */
  readonly debounceFrames: number;
  /** Exponential smoothing factor in (0, 1]; 1 means no smoothing. */
  readonly smoothing: number;
}

export type PinchState = 'none' | 'open' | 'pinch';

export interface PinchTracker {
  /** Feed one frame's landmarks (or undefined when no hand is tracked). Returns the stable state. */
  update(landmarks: readonly Point[] | undefined): { state: PinchState; ratio: number | undefined };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Thumb-to-index distance relative to hand size (wrist to middle knuckle), so it is scale-free. */
export function pinchRatio(landmarks: readonly Point[]): number | undefined {
  const [wrist, thumb, index, middle] = [landmarks[0], landmarks[4], landmarks[8], landmarks[9]];
  if (!wrist || !thumb || !index || !middle) return undefined;
  const size = distance(wrist, middle);
  return size > 0 ? distance(thumb, index) / size : undefined;
}

export function createPinchTracker(settings: PinchSettings): PinchTracker {
  if (!(settings.exitRatio > settings.enterRatio)) throw new RangeError('exitRatio must be greater than enterRatio.');
  let smoothed: number | undefined;
  let stable: PinchState = 'none';
  let candidate: PinchState = 'none';
  let held = 0;
  return {
    update(landmarks) {
      const raw = landmarks ? pinchRatio(landmarks) : undefined;
      if (raw === undefined) {
        smoothed = undefined;
      } else {
        smoothed = smoothed === undefined ? raw : smoothed + settings.smoothing * (raw - smoothed);
      }
      // Hysteresis: the threshold depends on the current stable state.
      const next: PinchState =
        smoothed === undefined
          ? 'none'
          : stable === 'pinch'
            ? smoothed > settings.exitRatio
              ? 'open'
              : 'pinch'
            : smoothed < settings.enterRatio
              ? 'pinch'
              : 'open';
      if (next === stable) {
        candidate = stable;
        held = 0;
      } else if (next === candidate) {
        held += 1;
        if (held >= settings.debounceFrames) {
          stable = next;
          held = 0;
        }
      } else {
        candidate = next;
        held = 1;
        if (held >= settings.debounceFrames) {
          stable = next;
          held = 0;
        }
      }
      return { state: stable, ratio: smoothed };
    },
  };
}
