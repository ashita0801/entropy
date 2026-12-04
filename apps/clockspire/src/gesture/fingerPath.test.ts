import { describe, expect, it } from 'vitest';
import { ARM_TIMEOUT_MS, createFingerPath, DOT_LAYOUT, fingertip } from './fingerPath';

const W = 1600;
const H = 900;

/** Moves the fingertip in a straight line from a to b in `steps` frames, 50 ms apart. */
function draw(path: ReturnType<typeof createFingerPath>, a: { x: number; y: number }, b: { x: number; y: number }, steps: number, t0 = 0) {
  const results = [];
  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps;
    results.push(path.update({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, t0 + i * 50, W, H));
  }
  return results;
}

describe('finger path (Observatory, one day per line)', () => {
  it('centre then right is one day forward, once', () => {
    const path = createFingerPath();
    const steps = draw(path, DOT_LAYOUT.centre, DOT_LAYOUT.right, 20);
    expect(steps.filter((s) => s.direction).map((s) => s.direction)).toEqual(['forward']);
  });

  it('centre then left is one day back', () => {
    const path = createFingerPath();
    const steps = draw(path, DOT_LAYOUT.centre, DOT_LAYOUT.left, 20);
    expect(steps.filter((s) => s.direction).map((s) => s.direction)).toEqual(['back']);
  });

  it('touching a side dot without starting at the centre does nothing', () => {
    const path = createFingerPath();
    const steps = draw(path, { x: 0.9, y: 0.2 }, DOT_LAYOUT.right, 20);
    expect(steps.some((s) => s.direction)).toBe(false);
  });

  it('a line that takes too long is dropped', () => {
    const path = createFingerPath();
    path.update(DOT_LAYOUT.centre, 0, W, H);
    const late = path.update(DOT_LAYOUT.right, ARM_TIMEOUT_MS + 100, W, H);
    expect(late.direction).toBeUndefined();
  });

  it('a lost frame does not break the line, and the trail grows while drawing', () => {
    const path = createFingerPath();
    path.update(DOT_LAYOUT.centre, 0, W, H);
    // points along the way, as fractions of the centre-to-right distance (the dots moved closer, owner 2026-12-04)
    const along = (k: number) => ({ x: DOT_LAYOUT.centre.x + (DOT_LAYOUT.right.x - DOT_LAYOUT.centre.x) * k, y: 0.5 });
    path.update(along(0.35), 50, W, H);
    expect(path.update(undefined, 100, W, H).phase).toBe('armed');
    const mid = path.update(along(0.6), 150, W, H);
    expect(mid.trail.length).toBeGreaterThan(2);
    expect(path.update(DOT_LAYOUT.right, 200, W, H).direction).toBe('forward');
  });

  it('staying on the side dot does not repeat; a new line must start at the centre', () => {
    const path = createFingerPath();
    draw(path, DOT_LAYOUT.centre, DOT_LAYOUT.right, 10);
    expect(path.update(DOT_LAYOUT.right, 2000, W, H).direction).toBeUndefined();
    const again = draw(path, DOT_LAYOUT.centre, DOT_LAYOUT.right, 10, 3000);
    expect(again.filter((s) => s.direction)).toHaveLength(1);
  });

  it('reads the index fingertip and mirrors it like the view', () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
    lm[8] = { x: 0.3, y: 0.4 };
    expect(fingertip(lm)).toEqual({ x: 0.7, y: 0.4 });
    expect(fingertip(undefined)).toBeUndefined();
  });
});
