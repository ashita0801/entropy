import { createElement, Fragment, useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';

/**
 * Destinations inside one realm app, kept in the browser URL (History API, no router dependency).
 * `/clockspire/` is the realm's first place; `/clockspire/archive` another, and so on. Back and
 * forward work, refreshing a nested URL works (the host serves the app shell for extension-less
 * paths), and moving between places never touches world state: it is presentation only.
 */
export interface PlaceSpec {
  /** URL segment after the realm base; '' is the realm's first place. */
  readonly id: string;
  readonly segment: string;
  readonly name: string;
  /** One short line naming what happens there. */
  readonly purpose: string;
}

export interface Places {
  readonly current: PlaceSpec;
  readonly all: readonly PlaceSpec[];
  /** True in tests: every place renders at once, so a single document still holds every control. */
  readonly showAll: boolean;
  /** Travel to another place in this realm. `state` rides along in history (for example a caught Drifter). */
  readonly go: (id: string, state?: Record<string, unknown>) => void;
  /** History state of the arrival, if any. */
  readonly arrival: Record<string, unknown> | undefined;
  readonly href: (id: string) => string;
}

const clean = (base: string) => (base.endsWith('/') ? base : `${base}/`);

function placeFromPath(places: readonly PlaceSpec[], base: string): PlaceSpec {
  const path = typeof window === 'undefined' ? base : window.location.pathname;
  const rest = path.startsWith(clean(base)) ? path.slice(clean(base).length) : '';
  const segment = rest.split('/')[0] ?? '';
  return places.find((p) => p.segment === segment) ?? places[0]!;
}

type Transition = (update: () => void) => void;

/** Resolves the running travel once React has committed the new place (see usePlaces). */
let settle: (() => void) | undefined;

/** Plays the realm's travel transition around a place change; plain swap under reduced motion. */
function travel(update: () => void, kind: string) {
  const doc = document as Document & { startViewTransition?: (cb: () => void | Promise<void>) => unknown };
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.dataset.travel = kind;
  if (!doc.startViewTransition || reduce) {
    update();
    return;
  }
  // React draws the new place a moment after the state change. Without waiting, the browser took
  // the "new" picture too early and the real page then jumped in after the animation (the rough lag).
  // A hidden tab aborts the transition ("Document hidden"): just swap, and never leave its promises unhandled.
  if (document.visibilityState === 'hidden') {
    update();
    return;
  }
  type ViewTransition = { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> };
  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        settle?.();
        const done = () => {
          if (settle === done) settle = undefined;
          resolve();
        };
        settle = done;
        update();
        window.setTimeout(done, 400); // same place, nothing to draw: never hold the page
      }),
  ) as ViewTransition | undefined;
  const ignore = () => undefined;
  transition?.ready?.catch(ignore);
  transition?.finished?.catch(ignore);
  transition?.updateCallbackDone?.catch(ignore);
}

export function usePlaces(places: readonly PlaceSpec[], base: string, options: { showAll?: boolean; transition?: Transition } = {}): Places {
  const [current, setCurrent] = useState(() => placeFromPath(places, base));
  const [arrival, setArrival] = useState<Record<string, unknown> | undefined>(() =>
    typeof window === 'undefined' ? undefined : ((window.history.state as Record<string, unknown> | null) ?? undefined),
  );
  const href = useCallback((id: string) => {
    const p = places.find((x) => x.id === id) ?? places[0]!;
    return clean(base) + p.segment;
  }, [places, base]);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const next = placeFromPath(places, base);
      travel(() => {
        setArrival((event.state as Record<string, unknown> | null) ?? undefined);
        setCurrent(next);
      }, 'back');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [places, base]);

  useEffect(() => {
    document.documentElement.dataset.place = current.id;
    document.title = `${current.name} · ENTROPY`;
  }, [current]);

  // The new place is on screen: let the travel transition take its picture now.
  useLayoutEffect(() => {
    settle?.();
  }, [current, arrival]);

  const go = useCallback(
    (id: string, state?: Record<string, unknown>) => {
      const next = places.find((p) => p.id === id);
      if (!next) return;
      const url = href(id);
      (options.transition ?? travel)(() => {
        if (window.location.pathname !== url || state) window.history.pushState(state ?? null, '', url);
        setArrival(state);
        setCurrent(next);
        window.scrollTo(0, 0);
      }, `to-${id}`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places, href],
  );

  return { current, all: places, showAll: options.showAll ?? false, go, arrival, href };
}

/** Renders its children only at the named place (or everywhere while `showAll`). */
export function Place({ at, places, children }: { at: string | readonly string[]; places: Places; children: ReactNode }) {
  const ids = typeof at === 'string' ? [at] : at;
  if (!places.showAll && !ids.includes(places.current.id)) return null;
  return createElement(Fragment, null, children);
}
