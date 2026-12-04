/**
 * Tick's optional sounds, made on the fly with the Web Audio API: no audio files, nothing fetched,
 * no autoplay. Silent until the visitor turns sound on (a click, so the browser allows audio), and
 * silent again when turned off. Every sound is short and quiet.
 */
export type TickSoundName = 'flap' | 'rustle' | 'land' | 'caw' | 'chirp' | 'click';

let context: AudioContext | undefined;
let enabled = false;
let noise: AudioBuffer | undefined;

export function tickSoundEnabled(): boolean {
  return enabled;
}

/** Turn Tick's sounds on or off. Must be called from a user gesture to turn them on. */
export function setTickSound(on: boolean): void {
  enabled = on;
  if (!on) {
    void context?.suspend();
    return;
  }
  const Ctor = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) {
    enabled = false;
    return;
  }
  context ??= new Ctor();
  void context.resume();
}

export function playTickSound(name: TickSoundName): void {
  if (!enabled || !context || context.state !== 'running') return;
  const ctx = context;
  const t = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  out.gain.value = 0.5;
  out.connect(ctx.destination);
  if (name === 'flap') {
    // A soft whoosh of feathers and a faint gear click on the downstroke.
    burst(ctx, out, t, 0.14, 'lowpass', 1100, 500, 0.16);
    tone(ctx, out, t + 0.02, 0.025, 'square', 2300, 2300, 0.02);
  } else if (name === 'rustle') {
    burst(ctx, out, t, 0.28, 'highpass', 2600, 3600, 0.05);
  } else if (name === 'land') {
    // Brass talons meeting the brass perch: a small metallic ring.
    burst(ctx, out, t, 0.05, 'bandpass', 3000, 3000, 0.08);
    tone(ctx, out, t, 0.45, 'sine', 1870, 1860, 0.05);
    tone(ctx, out, t, 0.32, 'sine', 2790, 2770, 0.03);
  } else if (name === 'click') {
    tone(ctx, out, t, 0.03, 'square', 1800, 1800, 0.025);
  } else if (name === 'chirp') {
    tone(ctx, out, t, 0.09, 'triangle', 1500, 2100, 0.06);
    tone(ctx, out, t + 0.12, 0.09, 'triangle', 1700, 2400, 0.05);
  } else {
    // "Kraa": a rough, falling call through two vocal-tract formants, said twice, quietly.
    for (const [start, pitch] of [
      [0, 1],
      [0.3, 0.92],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420 * pitch, t + start);
      osc.frequency.exponentialRampToValueAtTime(300 * pitch, t + start + 0.22);
      const gain = ctx.createGain();
      envelope(gain.gain, t + start, 0.24, 0.07);
      for (const [f, q] of [
        [1150, 4],
        [2500, 6],
      ] as const) {
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = f;
        band.Q.value = q;
        osc.connect(band).connect(gain);
      }
      gain.connect(out);
      osc.start(t + start);
      osc.stop(t + start + 0.26);
      burst(ctx, out, t + start, 0.2, 'bandpass', 1800, 1500, 0.02);
    }
  }
  setTimeout(() => out.disconnect(), 1200);
}

function envelope(param: AudioParam, start: number, length: number, peak: number): void {
  param.setValueAtTime(0.0001, start);
  param.exponentialRampToValueAtTime(peak, start + Math.min(0.02, length / 4));
  param.exponentialRampToValueAtTime(0.0001, start + length);
}

function tone(ctx: AudioContext, out: AudioNode, start: number, length: number, type: OscillatorType, from: number, to: number, peak: number): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  const gain = ctx.createGain();
  envelope(gain.gain, start, length, peak);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function burst(ctx: AudioContext, out: AudioNode, start: number, length: number, type: BiquadFilterType, from: number, to: number, peak: number): void {
  if (!noise) {
    noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    // A fixed pseudo-random sequence keeps the sound the same every time.
    let seed = 7;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  const gain = ctx.createGain();
  envelope(gain.gain, start, length, peak);
  source.connect(filter).connect(gain).connect(out);
  source.start(start);
  source.stop(start + length + 0.02);
}

/**
 * The Null's arrival: a sudden low boom, a sinking drone and a breathy whisper. Same rule as Tick's
 * sounds: silent unless the visitor turned sounds on.
 */
export function playNullSurge(): void {
  if (!enabled || !context || context.state !== 'running') return;
  const ctx = context;
  const t = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  out.gain.value = 0.6;
  out.connect(ctx.destination);
  // Boom: a falling sine hit.
  tone(ctx, out, t, 0.9, 'sine', 120, 38, 0.35);
  // Drone: two detuned saws through a closing low-pass.
  for (const f of [55, 55.7]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.7, t + 3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 3);
    const gain = ctx.createGain();
    envelope(gain.gain, t, 3.2, 0.09);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 3.3);
  }
  // Whisper: filtered breath, rising then gone.
  burst(ctx, out, t + 0.5, 1.6, 'bandpass', 900, 2600, 0.05);
  setTimeout(() => out.disconnect(), 4000);
}
