import { describe, expect, it } from 'vitest';
import { createPinchTracker, pinchRatio, type Point } from './pinch';

/** A synthetic hand: wrist at origin, middle knuckle 1 unit up, thumb and index `gap` apart. */
function hand(gap: number): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  points[0] = { x: 0, y: 0 };
  points[9] = { x: 0, y: -1 };
  points[4] = { x: 0.5, y: -0.8 };
  points[8] = { x: 0.5 + gap, y: -0.8 };
  return points;
}
const settings = { enterRatio: 0.35, exitRatio: 0.5, debounceFrames: 3, smoothing: 1 };

describe('pinch tracker (landmark replay)', () => {
  it('measures thumb-index distance relative to hand size', () => {
    expect(pinchRatio(hand(0.2))).toBeCloseTo(0.2);
    expect(pinchRatio([])).toBeUndefined();
  });

  it('open palm, pinch start, hold and release, with debounce', () => {
    const tracker = createPinchTracker(settings);
    const states = [0.9, 0.9, 0.9, 0.1, 0.1, 0.1, 0.1, 0.9, 0.9, 0.9].map((g) => tracker.update(hand(g)).state);
    // Starts at "none"; each change must hold for 3 frames before it is reported.
    expect(states).toEqual(['none', 'none', 'open', 'open', 'open', 'pinch', 'pinch', 'pinch', 'pinch', 'open']);
  });

  it('ignores jitter inside the hysteresis band and single-frame spikes', () => {
    const tracker = createPinchTracker(settings);
    for (const g of [0.9, 0.9, 0.9]) tracker.update(hand(g));
    const jitter = [0.1, 0.9, 0.1, 0.9, 0.42, 0.44, 0.4].map((g) => tracker.update(hand(g)).state);
    expect(jitter.every((s) => s === 'open')).toBe(true);
  });

  it('a pinch inside the band stays a pinch (hysteresis)', () => {
    const tracker = createPinchTracker(settings);
    for (const g of [0.1, 0.1, 0.1, 0.1]) tracker.update(hand(g));
    const held = [0.4, 0.45, 0.48, 0.42].map((g) => tracker.update(hand(g)).state);
    expect(held.every((s) => s === 'pinch')).toBe(true);
  });

  it('tracking loss and the hand leaving the frame end in "none" without a false pinch', () => {
    const tracker = createPinchTracker(settings);
    for (const g of [0.9, 0.9, 0.9]) tracker.update(hand(g));
    const lost = [undefined, undefined, undefined].map((h) => tracker.update(h).state);
    expect(lost).toEqual(['open', 'open', 'none']);
  });

  it('rejects inverted thresholds', () => {
    expect(() => createPinchTracker({ ...settings, enterRatio: 0.5, exitRatio: 0.4 })).toThrow(RangeError);
  });
});
