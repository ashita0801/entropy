/**
 * Swipe replay harness. Every sequence here is SYNTHETIC (generated in this file), not a recording
 * from a real camera. They exercise the logic only; real thresholds come from a device trial.
 */
import { describe, expect, it } from 'vitest';
import {
  createSwipeTracker,
  palmSample,
  SCRUB_STEP_MS,
  scrubIntent,
  scrubTarget,
  type PalmSample,
  type SwipeDirection,
} from './swipe';

const FRAME = 50; // about 20 processed frames a second, like the app's inference rate
const SIZE = 0.2; // hand size in normalised units

/** Frames moving from x0 to x1 (and y0 to y1) over `frames` frames. */
function path(x0: number, x1: number, frames: number, opts: { y0?: number; y1?: number; pinching?: boolean; startAt?: number; jitter?: number } = {}): PalmSample[] {
  const { y0 = 0.5, y1 = y0, pinching = false, startAt = 0, jitter = 0 } = opts;
  return Array.from({ length: frames + 1 }, (_, i) => ({
    x: x0 + ((x1 - x0) * i) / frames + (i % 2 ? jitter : -jitter),
    y: y0 + ((y1 - y0) * i) / frames,
    handSize: SIZE,
    pinching,
    at: startAt + i * FRAME,
  }));
}

function replay(samples: readonly (PalmSample | undefined)[]): SwipeDirection[] {
  const tracker = createSwipeTracker();
  return samples.map((s) => tracker.update(s)).filter((d): d is SwipeDirection => d !== undefined);
}

describe('swipe replay (synthetic)', () => {
  it('a clean swipe to the right turns time forward once; to the left, back once', () => {
    expect(replay(path(0.3, 0.7, 6))).toEqual(['forward']);
    expect(replay(path(0.7, 0.3, 6))).toEqual(['back']);
  });

  it('a slow drift over the same distance does nothing', () => {
    expect(replay(path(0.3, 0.7, 60))).toEqual([]);
  });

  it('moving while pinching does nothing (that is catching a Drifter)', () => {
    expect(replay(path(0.3, 0.7, 6, { pinching: true }))).toEqual([]);
  });

  it('small jitter in place does nothing', () => {
    expect(replay(path(0.5, 0.5, 30, { jitter: 0.01 }))).toEqual([]);
  });

  it('losing the hand mid-swipe cancels it', () => {
    const swipe = path(0.3, 0.7, 6);
    expect(replay([...swipe.slice(0, 3), undefined, ...swipe.slice(4).map((s) => ({ ...s, x: s.x }))])).toEqual([]);
  });

  it('a second swipe inside the cooldown is ignored; after it, it counts', () => {
    const first = path(0.3, 0.7, 6);
    const end = first.at(-1)!.at;
    const soon = path(0.7, 0.3, 6, { startAt: end + FRAME });
    const later = path(0.7, 0.3, 6, { startAt: end + 2_000 });
    expect(replay([...first, ...soon])).toEqual(['forward']);
    expect(replay([...first, ...later])).toEqual(['forward', 'back']);
  });

  it('mostly vertical motion does nothing', () => {
    expect(replay(path(0.4, 0.6, 6, { y0: 0.1, y1: 0.9 }))).toEqual([]);
  });

  it('a tiny hand far away needs proportionally less travel (scale-free)', () => {
    const small = path(0.45, 0.55, 6).map((s) => ({ ...s, handSize: 0.05 }));
    expect(replay(small)).toEqual(['forward']);
  });

  it('left and right hands mirror the same way: screen x comes from the mirrored palm', () => {
    const hand = (palmX: number) => [{ x: palmX, y: 0.8 }, ...Array(8).fill({ x: palmX, y: 0.7 }), { x: palmX, y: 0.6 }];
    // Camera x 0.7 to 0.3 is the visitor's hand moving to their right: forward.
    const samples = [0.7, 0.63, 0.57, 0.5, 0.43, 0.37, 0.3].map((x, i) => palmSample(hand(x), false, i * FRAME));
    expect(replay(samples)).toEqual(['forward']);
  });
});

describe('scrub intent', () => {
  const now = 1_000 * SCRUB_STEP_MS;
  const past = 7 * SCRUB_STEP_MS;
  const future = 14 * SCRUB_STEP_MS;

  it('is a view intent of one day, the same as a one-day slider move, never a command', () => {
    expect(scrubIntent('forward')).toEqual({ kind: 'scrub', deltaMs: SCRUB_STEP_MS, source: 'gesture' });
    expect(scrubTarget(undefined, now, scrubIntent('forward'), past, future)).toBe(scrubTarget(undefined, now, scrubIntent('forward', 'slider'), past, future));
  });

  it('is clamped to the Observatory range and returns to the live view on now', () => {
    expect(scrubTarget(undefined, now, scrubIntent('back'), past, future)).toBe(now - SCRUB_STEP_MS);
    expect(scrubTarget(now + future, now, scrubIntent('forward'), past, future)).toBe(now + future);
    expect(scrubTarget(now - past, now, scrubIntent('back'), past, future)).toBe(now - past);
    expect(scrubTarget(now - SCRUB_STEP_MS, now, scrubIntent('forward'), past, future)).toBeUndefined();
  });
});
