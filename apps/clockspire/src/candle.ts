/**
 * Candle blow detection (owner-approved MVP interaction). Microphone audio is analysed in the page
 * with Web Audio (RMS level only); nothing is recorded, stored or sent. Pure decision logic is in
 * `createBlowDetector`, so it is testable without a microphone.
 */
export interface BlowSettings {
  /** RMS level (0 to 1) a blow must exceed. Configurable; default 0.18. */
  readonly threshold: number;
  /** How long the level must stay above the threshold. */
  readonly sustainMs: number;
  /** Minimum time between two detected blows. */
  readonly cooldownMs: number;
}

export const DEFAULT_BLOW_SETTINGS: BlowSettings = { threshold: 0.18, sustainMs: 250, cooldownMs: 2_000 };

/** Feed `(level, timeMs)` samples; returns true exactly once per sustained blow. */
export function createBlowDetector(settings: BlowSettings) {
  let aboveSince: number | undefined;
  let lastBlow = Number.NEGATIVE_INFINITY;
  return (level: number, at: number): boolean => {
    if (level < settings.threshold) {
      aboveSince = undefined;
      return false;
    }
    aboveSince ??= at;
    if (at - aboveSince >= settings.sustainMs && at - lastBlow >= settings.cooldownMs) {
      lastBlow = at;
      aboveSince = undefined;
      return true;
    }
    return false;
  };
}

/** How easily a breath counts: the multiple of the room's noise floor a blow must reach. */
export type Sensitivity = 'low' | 'medium' | 'high';
const FLOOR_MULTIPLE: Record<Sensitivity, number> = { low: 6, medium: 4, high: 2.6 };
/** The quietest level that can count, per setting (RMS): Low needs a strong blow, High a soft breath. */
const MIN_LEVEL: Record<Sensitivity, number> = { low: 0.06, medium: 0.03, high: 0.015 };
/** A room this loud (RMS) is too noisy to tell a breath from the room. */
export const TOO_NOISY = 0.09;

export interface BreathSample {
  /** RMS level, 0 to 1. */
  readonly rms: number;
  /**
   * Spectral flatness, 0 to 1: near 1 for noise-like sound (a breath on the microphone), low for
   * tonal sound with clear harmonics (a voice, music, a beep).
   */
  readonly flatness: number;
}

export interface BreathSettings {
  /** The calibrated quiet-room RMS. */
  readonly floor: number;
  readonly sensitivity: Sensitivity;
  /** A breath must last this long. */
  readonly sustainMs?: number;
  /** After a breath, ignore everything for this long, and until the sound has died down. */
  readonly cooldownMs?: number;
  /** Lowest spectral flatness that counts as breath; set from the visitor's own test blow. */
  readonly flatnessMin?: number;
}

/**
 * Breath detection relative to the calibrated room: a blow is loud compared with the room's own
 * noise floor, noise-like rather than tonal (so ordinary speech rarely counts), and sustained.
 * One blow fires once: then a cooldown, and the sound must fall back before the next can count.
 * Feed one sample per animation frame. Pure, so it is testable without a microphone.
 */
export function createBreathDetector(settings: BreathSettings) {
  const sustainMs = settings.sustainMs ?? 220;
  const cooldownMs = settings.cooldownMs ?? 2_500;
  // Owner: "sensitivity looks the same for all three". In a quiet room every floor multiple fell under
  // one shared 0.03 minimum, so Low, Medium and High had the same threshold. Each now has its own floor.
  const threshold = Math.max(MIN_LEVEL[settings.sensitivity], settings.floor * FLOOR_MULTIPLE[settings.sensitivity]);
  const flatnessMin = settings.flatnessMin ?? 0.12;
  let since: number | undefined;
  let last = Number.NEGATIVE_INFINITY;
  let armed = true;
  // Owner (video 2026-12-04): a real blow is gusty. Frame by frame its level and breathiness dip for a
  // few frames, which restarted the count every time ("too short or too soft" while the meter was full).
  // A dip shorter than this no longer breaks a breath; a real pause still does.
  const graceMs = 140;
  let dipSince: number | undefined;
  return {
    threshold,
    /** True exactly once per sustained breath. */
    sample(sample: BreathSample, at: number): boolean {
      const loud = sample.rms >= threshold;
      // A breath is broadband noise; voiced speech is tonal and scores low here.
      const breathy = sample.flatness >= flatnessMin;
      if (!loud || !breathy) {
        if (sample.rms < threshold * 0.6) armed = true;
        dipSince ??= at;
        if (since === undefined || at - dipSince > graceMs) {
          since = undefined;
          dipSince = undefined;
        }
        return false;
      }
      dipSince = undefined;
      if (!armed || at - last < cooldownMs) {
        since = undefined;
        return false;
      }
      since ??= at;
      if (at - since >= sustainMs) {
        last = at;
        since = undefined;
        armed = false;
        return true;
      }
      return false;
    },
  };
}

export interface Microphone {
  /** Current RMS level, 0 to 1. */
  level(): number;
  /** Current RMS level and spectral flatness. */
  analyse(): BreathSample;
  /** Stops every track and closes the audio context. Safe to call twice. */
  stop(): void;
}

/** Requests the microphone. Call only from an explicit user action. */
export async function openMicrophone(): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    video: false,
  });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const spectrum = new Float32Array(analyser.frequencyBinCount);
  // Bins from about 100 Hz to about 8 kHz: where breath noise and speech both live.
  const binHz = context.sampleRate / analyser.fftSize;
  const lo = Math.max(1, Math.round(100 / binHz));
  const hi = Math.min(spectrum.length - 1, Math.round(8000 / binHz));
  let stopped = false;
  const rms = () => {
    analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (const sample of buffer) sum += sample * sample;
    return Math.sqrt(sum / buffer.length);
  };
  return {
    level() {
      if (stopped) return 0;
      return rms();
    },
    analyse() {
      if (stopped) return { rms: 0, flatness: 0 };
      analyser.getFloatFrequencyData(spectrum);
      let logSum = 0;
      let sum = 0;
      for (let i = lo; i <= hi; i += 1) {
        const power = 10 ** ((spectrum[i] ?? -140) / 10) + 1e-12;
        logSum += Math.log(power);
        sum += power;
      }
      const n = hi - lo + 1;
      const flatness = Math.exp(logSum / n) / (sum / n);
      return { rms: rms(), flatness };
    },
    stop() {
      if (stopped) return;
      stopped = true;
      for (const track of stream.getTracks()) track.stop();
      source.disconnect();
      void context.close();
    },
  };
}

export function describeMicrophoneError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Microphone permission was denied. Use the Postpone button instead.';
    if (error.name === 'NotFoundError') return 'No microphone was found. Use the Postpone button instead.';
    if (error.name === 'NotReadableError') return 'The microphone is in use by another application.';
  }
  return `The microphone could not start: ${error instanceof Error ? error.message : String(error)}`;
}
