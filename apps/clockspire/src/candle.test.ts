import { describe, expect, it } from 'vitest';
import { createBreathDetector } from './candle';

const breath = (rms: number) => ({ rms, flatness: 0.3 });
const voice = (rms: number) => ({ rms, flatness: 0.03 });

describe('breath detector (relative to the calibrated room)', () => {
  it('fires once for a sustained, breathy sound well above the room', () => {
    const d = createBreathDetector({ floor: 0.01, sensitivity: 'medium', sustainMs: 200, cooldownMs: 1000 });
    expect(d.threshold).toBeCloseTo(0.04);
    expect(d.sample(breath(0.2), 0)).toBe(false);
    expect(d.sample(breath(0.2), 100)).toBe(false);
    expect(d.sample(breath(0.2), 200)).toBe(true);
    // Still blowing: one breath is one postponement.
    expect(d.sample(breath(0.2), 400)).toBe(false);
    expect(d.sample(breath(0.2), 1500)).toBe(false);
  });

  it('needs the sound to die down before a second breath counts', () => {
    const d = createBreathDetector({ floor: 0.01, sensitivity: 'medium', sustainMs: 100, cooldownMs: 500 });
    expect(d.sample(breath(0.2), 0)).toBe(false);
    expect(d.sample(breath(0.2), 100)).toBe(true);
    expect(d.sample(breath(0.01), 700)).toBe(false);
    expect(d.sample(breath(0.2), 800)).toBe(false);
    expect(d.sample(breath(0.2), 900)).toBe(true);
  });

  it('ignores a loud voice (tonal sound) and short bursts', () => {
    const d = createBreathDetector({ floor: 0.01, sensitivity: 'medium', sustainMs: 200, flatnessMin: 0.12 });
    for (let t = 0; t <= 2000; t += 50) expect(d.sample(voice(0.3), t)).toBe(false);
    expect(d.sample(breath(0.2), 3000)).toBe(false);
    expect(d.sample(breath(0.01), 3100)).toBe(false);
    expect(d.sample(breath(0.2), 3150)).toBe(false);
  });

  it('a noisier room needs a stronger breath', () => {
    const quiet = createBreathDetector({ floor: 0.005, sensitivity: 'medium' });
    const noisy = createBreathDetector({ floor: 0.03, sensitivity: 'medium' });
    expect(noisy.threshold).toBeGreaterThan(quiet.threshold);
    expect(createBreathDetector({ floor: 0.03, sensitivity: 'low' }).threshold).toBeGreaterThan(noisy.threshold);
  });
});
