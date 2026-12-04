import type { HandWorkerReply, HandWorkerRequest } from './hand.worker';
import { loadHandModel } from './handModel';
import type { Point } from './spike/pinch';

/** The page's side of the hand model: one frame in flight at a time, answered asynchronously. */
export interface HandClient {
  detect(video: HTMLVideoElement, time: number): Promise<readonly Point[] | undefined>;
  close(): void;
}

/**
 * Starts the hand model in a worker so loading and inference never block the page. Falls back to
 * running it on the main thread (the previous behaviour) only if a worker cannot be created or
 * fails to load the model.
 */
export async function startHandClient(base: string): Promise<HandClient> {
  if (typeof Worker !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      return await startWorker(base);
    } catch {
      // Fall through to the main-thread model.
    }
  }
  const model = await loadHandModel(base);
  return { detect: async (video, time) => model.detect(video, time), close: () => model.close() };
}

function startWorker(base: string): Promise<HandClient> {
  // A classic worker on purpose: the MediaPipe loader brings in its WASM glue with importScripts,
  // which module workers do not have. The build bundles it as one classic script; under the dev
  // server it cannot start, and the main-thread fallback below takes over.
  const worker = new Worker(new URL('./hand.worker.ts', import.meta.url));
  const send = (message: HandWorkerRequest, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
  let waiting: ((landmarks: readonly Point[] | undefined) => void) | undefined;
  return new Promise<HandClient>((resolve, reject) => {
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      waiting?.(undefined);
      reject(new Error(event.message || 'The hand worker could not start.'));
    };
    worker.onmessage = (event: MessageEvent<HandWorkerReply>) => {
      const reply = event.data;
      if (reply.type === 'ready') {
        resolve({
          async detect(video, time) {
            if (waiting) return undefined;
            const frame = await createImageBitmap(video);
            return new Promise((answer) => {
              waiting = (landmarks) => {
                waiting = undefined;
                answer(landmarks);
              };
              send({ type: 'frame', frame, time }, [frame]);
            });
          },
          close() {
            worker.terminate();
            waiting?.(undefined);
          },
        });
      } else if (reply.type === 'error') {
        worker.terminate();
        reject(new Error(reply.message));
      } else {
        waiting?.(reply.landmarks);
      }
    };
    send({ type: 'init', base });
  });
}
