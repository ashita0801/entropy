/**
 * Optional microphone blow for the Lightless Hour exit. Same rule as Clockspire's candle
 * (`apps/clockspire/src/candle.ts`): the RMS level must stay above a threshold for a moment, with a
 * cooldown. Audio is analysed in the page only (Web Audio); nothing is recorded, stored or sent.
 * The microphone is requested only when the visitor presses the button. Thresholds are PROPOSED,
 * UNMEASURED (docs/DEVICE_TRIAL.md).
 */
export interface BlowSettings {
  readonly threshold: number;
  readonly sustainMs: number;
  readonly cooldownMs: number;
}

export const LIGHTLESS_BLOW_SETTINGS: BlowSettings = Object.freeze({ threshold: 0.18, sustainMs: 250, cooldownMs: 2_000 });

/** Owner 2026-12-04: "blowing does not work". A sensitivity choice, like the Clockspire candle's: the
 * level a blow must reach. Medium is the default; laptop microphones often stay under the old 0.18. */
export type BlowSensitivity = 'low' | 'medium' | 'high';
export const BLOW_THRESHOLD: Record<BlowSensitivity, number> = { low: 0.14, medium: 0.07, high: 0.035 };
export const blowSettingsFor = (s: BlowSensitivity): BlowSettings => ({ ...LIGHTLESS_BLOW_SETTINGS, threshold: BLOW_THRESHOLD[s] });

/** Feed `(level, timeMs)`; true exactly once per sustained blow. */
export function createBlowDetector(settings: BlowSettings = LIGHTLESS_BLOW_SETTINGS) {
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

export interface BlowMicrophone {
  /** Current RMS level, 0 to 1. */
  level(): number;
  /** Stops every track and closes the audio context. Safe to call twice. */
  stop(): void;
}

/** Opens the microphone. Call only from an explicit user action. */
export async function openBlowMicrophone(media: Pick<MediaDevices, 'getUserMedia'> | undefined = globalThis.navigator?.mediaDevices): Promise<BlowMicrophone> {
  if (!media?.getUserMedia || typeof AudioContext === 'undefined') {
    throw new DOMException('This browser offers no microphone here.', 'NotFoundError');
  }
  const stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  let stopped = false;
  return {
    level() {
      if (stopped) return 0;
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (const sample of buffer) sum += sample * sample;
      return Math.sqrt(sum / buffer.length);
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

export function describeMicError(error: unknown): string {
  const name = error instanceof DOMException || (error instanceof Error && error.name) ? (error as Error).name : '';
  if (name === 'NotAllowedError') return 'Microphone permission was denied. Hold the flame, or press Tab for a way back.';
  if (name === 'NotFoundError') return 'No microphone is available. Hold the flame, or press Tab for a way back.';
  if (name === 'NotReadableError') return 'The microphone is in use by another application. Hold the flame, or press Tab for a way back.';
  return `The microphone could not start: ${error instanceof Error ? error.message : String(error)}`;
}
