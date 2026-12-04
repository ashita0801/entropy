/**
 * World clients: what an app reads and writes through. Framework-free; an app subscribes with
 * React's `useSyncExternalStore` or anything similar.
 *
 * - `createMemoryWorldClient`: one in-memory engine. Synchronous, so existing UI tests keep
 *   their synchronous flow. Used for tests and as the fallback where IndexedDB is unavailable.
 * - `createRepositoryWorldClient`: the shared IndexedDB repository. Every command carries the
 *   generation the snapshot was read from; a `stale-generation` result triggers a re-read and is
 *   reported to the caller, never retried.
 *
 * A snapshot only changes after an authoritative read, so UI success always follows persistence.
 */
import type { Command, DomainEvent } from '@entropy/contracts';
import { createEngine, createInMemoryEventStore, demoAnchor, resetDecayDemo, resetShowcaseDemo, type Engine } from '@entropy/core';
import { LOCAL_WORLD_ID, type ActiveWorld, type GenerationKind, type RepositoryResult, type WorldRepository } from './repository';

export type WorldMode = 'memory' | 'shared';

export type WorldSnapshot =
  | { readonly status: 'loading'; readonly mode: WorldMode }
  /** Storage is ready but no world has been loaded yet. */
  | { readonly status: 'no-world'; readonly mode: WorldMode }
  | {
      readonly status: 'ready';
      readonly mode: WorldMode;
      readonly generationId: string;
      readonly kind: GenerationKind;
      readonly revision: number;
      readonly events: readonly DomainEvent[];
    }
  | { readonly status: 'error'; readonly mode: WorldMode; readonly error: string };

export type MaybePromise<T> = T | Promise<T>;

export interface WorldClient {
  getSnapshot(): WorldSnapshot;
  subscribe(listener: () => void): () => void;
  /** Submits a command against the generation of the current snapshot. */
  submit(command: Command): MaybePromise<RepositoryResult>;
  loadDemo(): MaybePromise<void>;
  resetDemo(): MaybePromise<void>;
  startEmptyWorld(): MaybePromise<void>;
  /** A fresh world holding the Decay demo seed (demo data). */
  loadDecayDemo(): MaybePromise<void>;
  /** Re-reads authoritative storage (on focus, visibility or a revision hint). */
  refresh(): MaybePromise<void>;
}

function createListeners() {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit() {
      for (const listener of listeners) listener();
    },
  };
}

/** `clock` anchors demo worlds to the load hour (default: the system clock; tests pass a fixed one). */
export function createMemoryWorldClient(initial?: Engine, clock: () => number = Date.now): WorldClient {
  let engine = initial ?? createEngine(createInMemoryEventStore());
  let generation = 1;
  let revision = 0;
  let kind: GenerationKind = 'empty';
  const { subscribe, emit } = createListeners();
  const build = (): WorldSnapshot => {
    revision += 1;
    return { status: 'ready', mode: 'memory', generationId: `memory-${generation}`, kind, revision, events: engine.history() };
  };
  let snapshot = build();
  /** `engine.history()` returns a new frozen array after every append, so identity tracks change. */
  const current = () => {
    if (snapshot.status === 'ready' && snapshot.events !== engine.history()) snapshot = build();
    return snapshot;
  };
  const replace = (next: Engine, nextKind: GenerationKind) => {
    engine = next;
    kind = nextKind;
    generation += 1;
    snapshot = build();
    emit();
  };
  return {
    getSnapshot: current,
    subscribe,
    submit(command) {
      const result = engine.submit(command);
      if (result.status !== 'accepted') return result;
      current();
      emit();
      return { ...result, revision };
    },
    loadDemo() {
      if (kind !== 'demo') replace(resetShowcaseDemo(demoAnchor(clock())), 'demo');
    },
    resetDemo: () => replace(resetShowcaseDemo(demoAnchor(clock())), 'demo'),
    startEmptyWorld: () => replace(createEngine(createInMemoryEventStore()), 'empty'),
    loadDecayDemo: () => replace(resetDecayDemo(demoAnchor(clock())), 'decay-demo'),
    refresh() {},
  };
}

export function createRepositoryWorldClient(repository: Promise<WorldRepository>): WorldClient {
  const { subscribe, emit } = createListeners();
  let snapshot: WorldSnapshot = { status: 'loading', mode: 'shared' };
  const set = (next: WorldSnapshot) => {
    snapshot = next;
    emit();
  };
  const fromActive = (active: ActiveWorld | undefined): WorldSnapshot =>
    active
      ? {
          status: 'ready',
          mode: 'shared',
          generationId: active.generationId,
          kind: active.kind,
          revision: active.revision,
          events: active.events,
        }
      : { status: 'no-world', mode: 'shared' };

  /** Applies a read only if it is newer than what is shown, so overlapping reads never go backwards. */
  const show = (active: ActiveWorld | undefined) => {
    const next = fromActive(active);
    if (
      next.status === 'ready' &&
      snapshot.status === 'ready' &&
      next.generationId === snapshot.generationId &&
      next.revision <= snapshot.revision
    ) {
      return;
    }
    set(next);
  };

  async function refresh() {
    try {
      show(await (await repository).readActive());
    } catch (error) {
      set({ status: 'error', mode: 'shared', error: error instanceof Error ? error.message : String(error) });
    }
  }

  void repository.then(
    (repo) => {
      repo.onRevision(() => void refresh());
      return refresh();
    },
    (error: unknown) =>
      set({ status: 'error', mode: 'shared', error: error instanceof Error ? error.message : String(error) }),
  );

  const lifecycle = (run: (repo: WorldRepository) => Promise<ActiveWorld>) => async () => {
    show(await run(await repository));
  };

  return {
    getSnapshot: () => snapshot,
    subscribe,
    async submit(command) {
      const current = snapshot;
      if (current.status !== 'ready') return { status: 'rejected', reason: 'No world is loaded yet.' };
      const result = await (await repository).submit({
        worldId: LOCAL_WORLD_ID,
        generationId: current.generationId,
        command,
      });
      if (result.status !== 'rejected') await refresh();
      return result;
    },
    loadDemo: lifecycle((repo) => repo.loadDemo()),
    resetDemo: lifecycle((repo) => repo.resetDemo()),
    startEmptyWorld: lifecycle((repo) => repo.startEmptyWorld()),
    loadDecayDemo: lifecycle((repo) => repo.loadDecayDemo()),
    refresh,
  };
}

/** Re-reads storage when the tab regains focus or becomes visible, so missed hints are recovered. */
export function reconcileOnFocus(client: WorldClient, target: Pick<Window, 'addEventListener'> & { document: Document }): void {
  target.addEventListener('focus', () => void client.refresh());
  target.document.addEventListener('visibilitychange', () => {
    if (target.document.visibilityState === 'visible') void client.refresh();
  });
}
