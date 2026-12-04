import { describe, expect, it } from 'vitest';
import { createSwipeTracker, DEFAULT_SWIPE_SETTINGS, OBSERVATORY_SWIPE_SETTINGS, type PalmSample } from './swipe';

/** A sideways sweep as a webcam sees it: ~20 reads a second, a little wobble, one blurred (lost) frame. */
function sweep(direction: 1 | -1, { travel = 0.22, ms = 600, handSize = 0.13, start = 1000 } = {}): (PalmSample | undefined)[] {
  const frames: (PalmSample | undefined)[] = [];
  const steps = Math.round(ms / 50);
  for (let i = 0; i <= steps; i += 1) {
    if (i === Math.floor(steps / 2)) { frames.push(undefined); continue; } // motion blur: hand lost for one read
    const t = i / steps;
    const eased = t * t * (3 - 2 * t); // the hand speeds up, then slows down
    frames.push({ x: 0.5 - (direction * travel) / 2 + direction * travel * eased, y: 0.5 + Math.sin(i) * 0.008, handSize, pinching: false, at: start + i * 50 });
  }
  return frames;
}

/** The Observatory skips frames without a hand (HandOfTime purpose="time"). */
function run(frames: (PalmSample | undefined)[], settings = OBSERVATORY_SWIPE_SETTINGS, skipLost = true) {
  const tracker = createSwipeTracker(settings);
  const out: string[] = [];
  for (const f of frames) {
    if (!f && skipLost) continue;
    const r = tracker.update(f);
    if (r) out.push(r);
  }
  return out;
}

describe('Observatory swipe (owner: the camera swipe did not register)', () => {
  it('a natural right sweep turns one day forward, a left sweep one day back', () => {
    expect(run(sweep(1))).toEqual(['forward']);
    expect(run(sweep(-1))).toEqual(['back']);
  });

  it('the old defaults missed the same sweep (the reported bug)', () => {
    expect(run(sweep(1), DEFAULT_SWIPE_SETTINGS, false)).toEqual([]);
  });

  it('a hand held still or drifting slowly turns nothing', () => {
    expect(run(sweep(1, { travel: 0.04 }))).toEqual([]);
    expect(run(sweep(1, { ms: 6000 }))).toEqual([]);
  });

  it('a calm one-second sweep of under a hand width registers (owner webcam video)', () => {
    expect(run(sweep(1, { travel: 0.1, ms: 1000, handSize: 0.15 }))).toEqual(['forward']);
    expect(run(sweep(-1, { travel: 0.1, ms: 1000, handSize: 0.15 }))).toEqual(['back']);
  });

  it('one sweep is one day, even with a second sweep right after (cooldown)', () => {
    const a = sweep(1);
    const b = sweep(1, { start: 1000 + 650 });
    expect(run([...a, ...b])).toEqual(['forward']);
  });
});
