/**
 * The Hand of Time's model runs here, off the page's main thread: loading the model and its first
 * GPU call can take seconds, and in the page that froze every animation. Frames arrive as
 * ImageBitmaps (transferred, never stored) and only landmarks go back. Nothing leaves this browser.
 */
import { loadHandModel, type HandModel } from './handModel';

export type HandWorkerRequest = { type: 'init'; base: string } | { type: 'frame'; frame: ImageBitmap; time: number };
export type HandWorkerReply =
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | { type: 'result'; landmarks: readonly { x: number; y: number; z: number }[] | undefined };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<HandWorkerRequest>) => void) | null;
  postMessage(message: HandWorkerReply): void;
};
let model: HandModel | undefined;

scope.onmessage = (event) => {
  const message = event.data;
  if (message.type === 'init') {
    // CPU in the worker: the GPU path's first call compiles shaders for seconds and, while it does,
    // the page's own drawing waits on the same GPU, which is the stall visitors saw. CPU inference
    // here costs no page time at all.
    loadHandModel(message.base, 'CPU').then(
      (loaded) => {
        model = loaded;
        scope.postMessage({ type: 'ready' });
      },
      (error: unknown) => scope.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) }),
    );
    return;
  }
  const { frame, time } = message;
  try {
    const found = model?.detect(frame, time);
    scope.postMessage({ type: 'result', landmarks: found?.map(({ x, y, z }) => ({ x, y, z: z ?? 0 })) });
  } catch {
    scope.postMessage({ type: 'result', landmarks: undefined });
  } finally {
    frame.close();
  }
};
