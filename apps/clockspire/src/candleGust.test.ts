import { describe, expect, it } from 'vitest';
import { createBreathDetector } from './candle';

/** A real blow as a laptop microphone hears it: ~60 frames a second, loud and breathy, but gusty. */
function gustyBlow(start: number, ms: number, level: number) {
  const frames = [];
  for (let t = 0; t <= ms; t += 16) {
    const dip = Math.floor(t / 16) % 5 === 2; // every fifth frame the gust drops for a moment
    frames.push({ at: start + t, rms: dip ? level * 0.4 : level, flatness: dip ? 0.03 : 0.3 });
  }
  return frames;
}

describe('breath detector, owner report: the meter was full but the blow never counted', () => {
  it('a gusty half-second blow puts the candle out once', () => {
    const d = createBreathDetector({ floor: 0.004, sensitivity: 'medium', flatnessMin: 0.12 });
    const fired = gustyBlow(1000, 500, 0.12).filter((f) => d.sample(f, f.at)).length;
    expect(fired).toBe(1);
  });

  it('a real pause still breaks a breath (two short puffs are not one blow)', () => {
    const d = createBreathDetector({ floor: 0.004, sensitivity: 'medium', flatnessMin: 0.12, sustainMs: 220 });
    const puff = (start: number) => [0, 16, 32, 48, 64, 80, 96, 112].map((t) => ({ at: start + t, rms: 0.12, flatness: 0.3 }));
    const quiet = (start: number) => Array.from({ length: 20 }, (_, i) => ({ at: start + i * 16, rms: 0.001, flatness: 0.5 }));
    const frames = [...puff(1000), ...quiet(1120), ...puff(1450)];
    expect(frames.filter((f) => d.sample(f, f.at)).length).toBe(0);
  });

  it('Low, Medium and High really differ in a quiet room', () => {
    const t = (s: 'low' | 'medium' | 'high') => createBreathDetector({ floor: 0.003, sensitivity: s }).threshold;
    expect(t('low')).toBeGreaterThan(t('medium'));
    expect(t('medium')).toBeGreaterThan(t('high'));
  });
});
