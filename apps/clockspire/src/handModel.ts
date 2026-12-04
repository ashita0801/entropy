import type { Point } from './spike/pinch';

/** One hand-model call: the first hand's 21 landmarks (normalised 0..1), or undefined. */
export interface HandModel {
  detect(source: TexImageSource, time: number): readonly Point[] | undefined;
  close(): void;
}

/**
 * Loads the locally packaged MediaPipe hand model (the preferred delegate, the other if it fails) and runs
 * one warm-up call on a blank frame, so the slow first-call shader and kernel setup happens here,
 * during "Starting…", and never on the first live frame. Used inside the hand worker, and on the
 * main thread only when a worker cannot start.
 * `base` must be an absolute URL to the `mediapipe` folder.
 */
export async function loadHandModel(base: string, prefer: 'GPU' | 'CPU' = 'GPU'): Promise<HandModel> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(`${base}/wasm`);
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: `${base}/hand_landmarker.task`, delegate },
    runningMode: 'VIDEO' as const,
    numHands: 1,
  });
  const landmarker = await HandLandmarker.createFromOptions(fileset, options(prefer)).catch(() =>
    HandLandmarker.createFromOptions(fileset, options(prefer === 'GPU' ? 'CPU' : 'GPU')),
  );
  let last = 0;
  const detect = (source: TexImageSource, time: number) => {
    // The model needs strictly increasing timestamps.
    last = Math.max(time, last + 1);
    return landmarker.detectForVideo(source, last).landmarks[0];
  };
  const blank = blankFrame();
  if (blank) detect(blank, performance.now());
  return { detect, close: () => landmarker.close() };
}

function blankFrame(): TexImageSource | undefined {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(640, 480);
    canvas.getContext('2d')?.fillRect(0, 0, 640, 480);
    return canvas as unknown as TexImageSource;
  }
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  canvas.getContext('2d')?.fillRect(0, 0, 640, 480);
  return canvas;
}
