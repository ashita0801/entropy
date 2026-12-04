/**
 * A tiny frame player for character motion studies. It swaps the `src` of one <img> directly, so
 * playing a sequence never re-renders React. Only the frames a sequence needs are decoded, just
 * before it plays. While the tab is hidden, it waits instead of running.
 */
export interface FrameStep {
  /** Index into the frame list. */
  readonly frame: number;
  /** How long to hold this frame, in ms. */
  readonly ms: number;
}

export interface FrameSequencer {
  /** Plays the steps in order. Resolves true when finished, false when cancelled. */
  play(steps: readonly FrameStep[]): Promise<boolean>;
  /** Shows one frame at once and stops any sequence. */
  show(frame: number): void;
  /** Stops any sequence. */
  cancel(): void;
  readonly busy: boolean;
}

const decoded = new Map<string, Promise<void>>();

function decode(url: string): Promise<void> {
  let done = decoded.get(url);
  if (!done) {
    const image = new Image();
    image.src = url;
    done = (image.decode ? image.decode() : Promise.resolve()).catch(() => undefined);
    decoded.set(url, done);
  }
  return done;
}

export function createFrameSequencer(img: HTMLImageElement, frames: readonly string[]): FrameSequencer {
  let run = 0;
  let busy = false;
  const wait = (ms: number, id: number) =>
    new Promise<boolean>((resolve) => {
      let left = ms;
      let last = performance.now();
      const tick = () => {
        if (id !== run) return resolve(false);
        const now = performance.now();
        // Time only passes while the page is visible.
        if (document.visibilityState === 'visible') left -= now - last;
        last = now;
        if (left <= 0) resolve(true);
        else setTimeout(tick, Math.min(left, 120));
      };
      setTimeout(tick, Math.min(ms, 120));
    });
  const set = (frame: number) => {
    const url = frames[frame];
    if (url && img.getAttribute('src') !== url) img.src = url;
  };
  return {
    get busy() {
      return busy;
    },
    async play(steps) {
      const id = ++run;
      busy = true;
      await Promise.all([...new Set(steps.map((s) => frames[s.frame]).filter(Boolean))].map((u) => decode(u!)));
      for (const step of steps) {
        if (id !== run) break;
        set(step.frame);
        if (!(await wait(step.ms, id))) break;
      }
      const finished = id === run;
      if (finished) busy = false;
      return finished;
    },
    show(frame) {
      run += 1;
      busy = false;
      set(frame);
    },
    cancel() {
      run += 1;
      busy = false;
    },
  };
}

/**
 * Like the frame sequencer, but each change of frame dissolves smoothly into the next (two stacked
 * <img> layers, opacity only). For slow, eerie motion where hard swaps look cheap. `fade` is the
 * dissolve time in ms; each step's `ms` is how long the frame holds after it has arrived.
 */
export function createCrossfader(a: HTMLImageElement, b: HTMLImageElement, frames: readonly string[], fade = 420): FrameSequencer {
  let run = 0;
  let busy = false;
  let front = a;
  let back = b;
  for (const img of [a, b]) img.style.transition = `opacity ${fade}ms ease-in-out`;
  a.style.opacity = '1';
  b.style.opacity = '0';
  const hold = (ms: number, id: number) =>
    new Promise<boolean>((resolve) => {
      let left = ms;
      let last = performance.now();
      const tick = () => {
        if (id !== run) return resolve(false);
        const now = performance.now();
        if (document.visibilityState === 'visible') left -= now - last;
        last = now;
        if (left <= 0) resolve(true);
        else setTimeout(tick, Math.min(left, 120));
      };
      setTimeout(tick, Math.min(ms, 120));
    });
  const to = async (frame: number) => {
    const url = frames[frame];
    if (!url || front.getAttribute('src') === url) return;
    await decode(url);
    back.src = url;
    back.style.opacity = '1';
    front.style.opacity = '0';
    [front, back] = [back, front];
  };
  return {
    get busy() {
      return busy;
    },
    async play(list) {
      const id = ++run;
      busy = true;
      await Promise.all([...new Set(list.map((s) => frames[s.frame]).filter(Boolean))].map((u) => decode(u!)));
      for (const step of list) {
        if (id !== run) break;
        await to(step.frame);
        if (!(await hold(fade + step.ms, id))) break;
      }
      const finished = id === run;
      if (finished) busy = false;
      return finished;
    },
    show(frame) {
      run += 1;
      busy = false;
      void to(frame);
    },
    cancel() {
      run += 1;
      busy = false;
    },
  };
}

/** A step list from frame indices at one pace, e.g. a wingbeat. */
export function steps(frames: readonly number[], ms: number): FrameStep[] {
  return frames.map((frame) => ({ frame, ms }));
}
