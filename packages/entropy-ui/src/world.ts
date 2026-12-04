import type { DomainEvent } from '@entropy/contracts';
import type { MaybePromise, WorldClient, WorldSnapshot } from '@entropy/persistence';
import { useSyncExternalStore } from 'react';

const NO_EVENTS: readonly DomainEvent[] = Object.freeze([]);

export function useWorld(client: WorldClient): { snapshot: WorldSnapshot; events: readonly DomainEvent[] } {
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot);
  return { snapshot, events: snapshot.status === 'ready' ? snapshot.events : NO_EVENTS };
}

/**
 * Runs `next` on the value now if it is synchronous, or when the promise settles.
 * (Never name a module export `then`: it makes the module namespace a thenable.)
 */
export function whenSettled<T>(value: MaybePromise<T>, next: (resolved: T) => void): void {
  if (value instanceof Promise) void value.then(next);
  else next(value);
}

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export type TimeMode = 'now' | 'past' | 'future';

/** Which kind of view `viewAt` is, relative to the live clock. */
export function timeMode(viewAt: number | undefined, now: number): TimeMode {
  if (viewAt === undefined) return 'now';
  return viewAt > now ? 'future' : 'past';
}
