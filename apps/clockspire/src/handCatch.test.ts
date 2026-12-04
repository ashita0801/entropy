/**
 * Landmark replay harness for the Hand of Time: synthetic recorded hand sequences run through the
 * same pinch tracker settings as the app and the pure catch controller. No camera is needed.
 */
import { describe, expect, it } from 'vitest';
import { createCatchController } from './handCatch';
import { createPinchTracker, type Point } from './spike/pinch';

const SETTINGS = { enterRatio: 0.35, exitRatio: 0.5, debounceFrames: 2, smoothing: 0.5 };
const VIEW = 1000;

type Pose = 'open' | 'pinch' | 'lost';
/** One recorded frame: a pose and the palm's normalised x (0 to 1, camera image coordinates). */
type Frame = readonly [Pose, number];

/** 21 MediaPipe-style landmarks: hand size 0.2 (wrist to middle knuckle), thumb-index gap set by pose. */
function hand(pose: Exclude<Pose, 'lost'>, palmX: number, gapRatio?: number): Point[] {
  const ratio = gapRatio ?? (pose === 'pinch' ? 0.1 : 0.9);
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: palmX, y: 0.6 }));
  points[0] = { x: palmX, y: 0.8 }; // wrist
  points[9] = { x: palmX, y: 0.6 }; // middle knuckle (palm centre)
  points[4] = { x: palmX - (ratio * 0.2) / 2, y: 0.55 }; // thumb tip
  points[8] = { x: palmX + (ratio * 0.2) / 2, y: 0.55 }; // index tip
  return points;
}

/** Drifter A sits on the left of the screen, B on the right. The view is mirrored like the app. */
const nearest = (point: { x: number }) => (point.x < VIEW / 2 ? 'a' : 'b');

function replay(frames: readonly (Frame | readonly [Pose, number, number])[], drifters: (i: number) => readonly string[] = () => ['a', 'b']) {
  const tracker = createPinchTracker(SETTINGS);
  const catcher = createCatchController(nearest);
  const caught: string[] = [];
  const steps = frames.map(([pose, palmX, gap], i) => {
    const landmarks = pose === 'lost' ? undefined : hand(pose, palmX, gap);
    const { state } = tracker.update(landmarks);
    const palm = landmarks?.[9];
    const point = palm ? { x: (1 - palm.x) * VIEW, y: palm.y * VIEW } : undefined;
    const step = catcher.step({ state, point }, drifters(i));
    if (step.caught) caught.push(step.caught);
    return { state, ...step };
  });
  return { caught, steps };
}

const repeat = (n: number, frame: Frame): Frame[] => Array.from({ length: n }, () => frame);
// Palm x 0.8 in the camera image is on the left of the mirrored screen (Drifter A); 0.2 is B.
const LEFT = 0.8;
const RIGHT = 0.2;

describe('Hand of Time replay', () => {
  it('open, pinch, open over a Drifter catches it exactly once', () => {
    const { caught, steps } = replay([...repeat(5, ['open', LEFT]), ...repeat(6, ['pinch', LEFT]), ...repeat(6, ['open', LEFT])]);
    expect(caught).toEqual(['a']);
    expect(steps[4]!.pointed).toBe('a');
    expect(steps[10]!.held).toBe('a');
  });

  it('movement without a pinch never catches', () => {
    const frames: Frame[] = Array.from({ length: 30 }, (_, i) => ['open', i % 2 ? LEFT : RIGHT]);
    expect(replay(frames).caught).toEqual([]);
  });

  it('a single-frame gap flicker during a pinch does not release it', () => {
    const frames = [
      ...repeat(4, ['open', LEFT]),
      ...repeat(5, ['pinch', LEFT]),
      ['pinch', LEFT, 0.6] as const, // one noisy frame above the exit threshold
      ...repeat(5, ['pinch', LEFT]),
    ];
    const { caught, steps } = replay(frames);
    expect(caught).toEqual([]);
    expect(steps.at(-1)!.held).toBe('a');
  });

  it('brief tracking loss keeps the hold; opening afterwards still catches', () => {
    const frames: Frame[] = [...repeat(4, ['open', LEFT]), ...repeat(5, ['pinch', LEFT]), ['lost', 0], ...repeat(3, ['pinch', LEFT]), ...repeat(6, ['open', LEFT])];
    expect(replay(frames).caught).toEqual(['a']);
  });

  it('long tracking loss cancels the hold and catches nothing', () => {
    const frames: Frame[] = [...repeat(4, ['open', LEFT]), ...repeat(5, ['pinch', LEFT]), ...repeat(6, ['lost', 0]), ...repeat(6, ['open', LEFT])];
    expect(replay(frames).caught).toEqual([]);
  });

  it('the held Drifter is fixed at pinch time even if the hand moves', () => {
    const frames: Frame[] = [...repeat(4, ['open', LEFT]), ...repeat(3, ['pinch', LEFT]), ...repeat(4, ['pinch', RIGHT]), ...repeat(6, ['open', RIGHT])];
    expect(replay(frames).caught).toEqual(['a']);
  });

  it('a pinch with no Drifters, or a Drifter that disappears while held, catches nothing', () => {
    const frames: Frame[] = [...repeat(4, ['open', LEFT]), ...repeat(5, ['pinch', LEFT]), ...repeat(6, ['open', LEFT])];
    expect(replay(frames, () => []).caught).toEqual([]);
    // Drifter A is restored in another tab at frame 7, while it is held.
    expect(replay(frames, (i) => (i < 7 ? ['a', 'b'] : ['b'])).caught).toEqual([]);
  });

  it('repeated catch-and-release cycles report one catch per cycle', () => {
    const cycle: Frame[] = [...repeat(4, ['open', RIGHT]), ...repeat(4, ['pinch', RIGHT]), ...repeat(4, ['open', RIGHT])];
    expect(replay([...cycle, ...cycle, ...cycle]).caught).toEqual(['b', 'b', 'b']);
  });
});
