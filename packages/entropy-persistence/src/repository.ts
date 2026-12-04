/**
 * Shared-world browser repository (architecture approved 2026-12-02).
 *
 * An asynchronous IndexedDB boundary outside @entropy/core. Core stays synchronous and pure:
 * inside one readwrite transaction the repository reads the active generation's authoritative
 * log, replays it into the pure in-memory engine, lets `Engine.submit` validate and decide, and
 * writes the single resulting event. Nothing else is awaited inside a transaction, so the
 * transaction stays active, and IndexedDB serialises overlapping readwrite transactions across
 * tabs, which keeps sequence allocation, idempotency and the stale-generation check atomic.
 *
 * Stores (database version 1):
 * - `meta`:     `{ key: 'active', worldId, generationId, revision }`, the active-generation pointer.
 * - `worlds`:   one record per generation; written once with `add`, never changed or deleted.
 * - `events`:   `[generationId, seq]` to the event; append-only.
 * - `commands`: `[generationId, commandId]` to the seq of the event it produced (idempotency).
 *
 * BroadcastChannel messages are hints only. Every reader re-reads IndexedDB, and an app also
 * re-reads on focus or reload, so a missed message is recoverable.
 */
import { CommandEnvelopeSchema, EventSchema, type DomainEvent } from '@entropy/contracts';
import { createDecayDemoSeed, createEngine, createInMemoryEventStore, createShowcaseSeed, demoAnchor } from '@entropy/core';

export const DB_NAME = 'entropy-world';
export const DB_VERSION = 1;
/** One local world per browser origin; generations are its successive histories. */
export const LOCAL_WORLD_ID = 'entropy-local';
export const REVISION_CHANNEL = 'entropy-world-revisions';

/** 'decay-demo': the separate Decay demo seed (demo data, owner request 2026-12-03). */
export type GenerationKind = 'demo' | 'empty' | 'decay-demo';

export interface GenerationRecord {
  readonly generationId: string;
  readonly worldId: string;
  readonly kind: GenerationKind;
  /** Wall-clock time the generation was created, supplied by the injected clock. */
  readonly createdAt: number;
}

export interface ActiveWorld {
  readonly worldId: string;
  readonly generationId: string;
  readonly kind: GenerationKind;
  readonly revision: number;
  readonly events: readonly DomainEvent[];
}

export type RepositoryResult =
  | { readonly status: 'accepted'; readonly event: DomainEvent; readonly revision: number }
  | { readonly status: 'duplicate'; readonly event: DomainEvent }
  | { readonly status: 'rejected'; readonly reason: string }
  /** The command was built for a generation that is no longer active. Nothing was appended. */
  | { readonly status: 'stale-generation'; readonly activeGenerationId: string | undefined }
  /** Storage failed (for example quota). The transaction rolled back; nothing was appended. */
  | { readonly status: 'failed'; readonly reason: string };

export interface RevisionNotice {
  readonly worldId: string;
  readonly generationId: string;
  readonly revision: number;
}

/** The subset of `BroadcastChannel` the repository uses. */
export interface ChannelLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  close(): void;
}

export interface RepositoryOptions {
  readonly indexedDB: IDBFactory;
  /** Wall-clock time for generation metadata. Never used for domain decisions. */
  readonly clock: () => number;
  readonly newId: () => string;
  /** Omit, or return undefined, where BroadcastChannel is unavailable; focus re-reads still work. */
  readonly openChannel?: (name: string) => ChannelLike | undefined;
  readonly dbName?: string;
}

export interface WorldRepository {
  /** The authoritative active generation, or undefined before the first Load Demo / Start Empty. */
  readActive(): Promise<ActiveWorld | undefined>;
  /** Appends at most one event, only if the envelope's generation is the active one. */
  submit(envelope: unknown): Promise<RepositoryResult>;
  /** Safe and repeatable: keeps an active demo, else reopens the latest demo, else creates one. */
  loadDemo(): Promise<ActiveWorld>;
  /** Explicit: a fresh demo generation from the seed, made active. The previous one is kept. */
  resetDemo(): Promise<ActiveWorld>;
  /** A fresh empty generation, made active. The previous one is kept. */
  startEmptyWorld(): Promise<ActiveWorld>;
  /** A fresh Decay demo generation (demo data), made active. The previous one is kept. */
  loadDecayDemo(): Promise<ActiveWorld>;
  listGenerations(): Promise<readonly GenerationRecord[]>;
  readGeneration(generationId: string): Promise<readonly DomainEvent[]>;
  /** Hints from this or other tabs that the active world changed. Returns an unsubscribe function. */
  onRevision(listener: (notice: RevisionNotice) => void): () => void;
  close(): void;
}

export class CorruptGenerationError extends Error {
  override readonly name = 'CorruptGenerationError';
}

interface ActivePointer {
  readonly key: 'active';
  readonly worldId: string;
  readonly generationId: string;
  readonly revision: number;
}

interface EventRecord {
  readonly generationId: string;
  readonly seq: number;
  readonly event: DomainEvent;
}

interface CommandRecord {
  readonly generationId: string;
  readonly commandId: string;
  readonly seq: number;
}

const ACTIVE_KEY = 'active';

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Resolves on commit, rejects on abort. Created immediately so no transaction event is missed. */
function completion(tx: IDBTransaction): Promise<void> {
  const promise = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted.', 'AbortError'));
  });
  promise.catch(() => undefined);
  return promise;
}

function generationRange(generationId: string): IDBKeyRange {
  return IDBKeyRange.bound([generationId, 0], [generationId, Number.POSITIVE_INFINITY]);
}

/** Validates the stored log: every event matches the contract and `seq` runs 0, 1, 2 ... */
function toLog(generationId: string, records: readonly EventRecord[]): DomainEvent[] {
  return records.map((record, index) => {
    const parsed = EventSchema.safeParse(record.event);
    if (!parsed.success || record.seq !== index || parsed.data.seq !== index) {
      throw new CorruptGenerationError(`Generation ${generationId} has an invalid event at position ${index}.`);
    }
    return parsed.data;
  });
}

function message(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Browser storage is full. Nothing was saved.';
  }
  return error instanceof Error ? error.message : String(error);
}

export function openDatabase(factory: IDBFactory, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, DB_VERSION);
    open.onupgradeneeded = (event) => {
      const db = open.result;
      // Version 1 schema. Later versions add migrations here, keyed on `event.oldVersion`.
      if (event.oldVersion < 1) {
        db.createObjectStore('meta', { keyPath: 'key' });
        db.createObjectStore('worlds', { keyPath: 'generationId' });
        db.createObjectStore('events', { keyPath: ['generationId', 'seq'] });
        db.createObjectStore('commands', { keyPath: ['generationId', 'commandId'] });
      }
    };
    open.onsuccess = () => {
      const db = open.result;
      // Another tab is upgrading the schema: release the connection instead of blocking it.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('The ENTROPY database is open in an older tab. Close it and reload.'));
  });
}

export async function openWorldRepository(options: RepositoryOptions): Promise<WorldRepository> {
  const db = await openDatabase(options.indexedDB, options.dbName);
  const channel = options.openChannel?.(REVISION_CHANNEL);
  const listeners = new Set<(notice: RevisionNotice) => void>();

  const notify = (notice: RevisionNotice) => {
    for (const listener of listeners) listener(notice);
    channel?.postMessage(notice);
  };
  channel?.addEventListener('message', (event) => {
    const data: unknown = event.data;
    if (data && typeof data === 'object' && typeof (data as RevisionNotice).generationId === 'string') {
      for (const listener of listeners) listener(data as RevisionNotice);
    }
  });

  /** Writes a new generation and points `active` at it, inside the caller's transaction. */
  function writeGeneration(tx: IDBTransaction, kind: GenerationKind, previous: ActivePointer | undefined): ActivePointer {
    const generation: GenerationRecord = {
      generationId: options.newId(),
      worldId: LOCAL_WORLD_ID,
      kind,
      createdAt: options.clock(),
    };
    tx.objectStore('worlds').add(generation);
    const events = tx.objectStore('events');
    // Demo worlds are anchored to the load hour (owner request 2026-12-03), so due dates, leaks and
    // decay read the same on any day; the same anchor always gives the same events.
    const anchor = demoAnchor(generation.createdAt);
    if (kind === 'demo') {
      for (const event of createShowcaseSeed(anchor)) events.add({ generationId: generation.generationId, seq: event.seq, event });
    }
    if (kind === 'decay-demo') {
      for (const event of createDecayDemoSeed(anchor)) events.add({ generationId: generation.generationId, seq: event.seq, event });
    }
    const pointer: ActivePointer = {
      key: ACTIVE_KEY,
      worldId: LOCAL_WORLD_ID,
      generationId: generation.generationId,
      revision: (previous?.revision ?? 0) + 1,
    };
    tx.objectStore('meta').put(pointer);
    return pointer;
  }

  async function switchGeneration(mode: 'load-demo' | 'reset-demo' | 'empty' | 'decay-demo'): Promise<ActiveWorld> {
    const tx = db.transaction(['meta', 'worlds', 'events'], 'readwrite');
    const committed = completion(tx);
    const previous = (await request(tx.objectStore('meta').get(ACTIVE_KEY))) as ActivePointer | undefined;
    let pointer: ActivePointer | undefined;
    if (mode === 'load-demo') {
      const worlds = (await request(tx.objectStore('worlds').getAll())) as GenerationRecord[];
      const current = previous && worlds.find((w) => w.generationId === previous.generationId);
      if (current?.kind === 'demo') {
        pointer = previous;
      } else {
        const latestDemo = worlds
          .filter((w) => w.kind === 'demo')
          .sort((a, b) => b.createdAt - a.createdAt || (a.generationId < b.generationId ? 1 : -1))[0];
        if (latestDemo) {
          pointer = {
            key: ACTIVE_KEY,
            worldId: latestDemo.worldId,
            generationId: latestDemo.generationId,
            revision: (previous?.revision ?? 0) + 1,
          };
          tx.objectStore('meta').put(pointer);
        }
      }
    }
    pointer ??= writeGeneration(tx, mode === 'empty' ? 'empty' : mode === 'decay-demo' ? 'decay-demo' : 'demo', previous);
    await committed;
    if (pointer !== previous) notify({ worldId: pointer.worldId, generationId: pointer.generationId, revision: pointer.revision });
    const active = await readActive();
    if (!active) throw new Error('The active world could not be read after it was created.');
    return active;
  }

  async function readActive(): Promise<ActiveWorld | undefined> {
    const tx = db.transaction(['meta', 'worlds', 'events'], 'readonly');
    const pointer = (await request(tx.objectStore('meta').get(ACTIVE_KEY))) as ActivePointer | undefined;
    if (!pointer) return undefined;
    const world = (await request(tx.objectStore('worlds').get(pointer.generationId))) as GenerationRecord | undefined;
    const records = (await request(tx.objectStore('events').getAll(generationRange(pointer.generationId)))) as EventRecord[];
    if (!world) throw new CorruptGenerationError(`Active generation ${pointer.generationId} has no metadata.`);
    return {
      worldId: pointer.worldId,
      generationId: pointer.generationId,
      kind: world.kind,
      revision: pointer.revision,
      events: Object.freeze(toLog(pointer.generationId, records)),
    };
  }

  async function submit(input: unknown): Promise<RepositoryResult> {
    const parsed = CommandEnvelopeSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return { status: 'rejected', reason: `Invalid command. ${where}${issue?.message ?? 'unknown error'}` };
    }
    const { worldId, generationId, command } = parsed.data;
    let notice: RevisionNotice | undefined;
    try {
      const tx = db.transaction(['meta', 'events', 'commands'], 'readwrite');
      const committed = completion(tx);
      const meta = tx.objectStore('meta');
      const events = tx.objectStore('events');
      const commands = tx.objectStore('commands');

      const pointer = (await request(meta.get(ACTIVE_KEY))) as ActivePointer | undefined;
      if (!pointer || pointer.worldId !== worldId || pointer.generationId !== generationId) {
        await committed;
        return { status: 'stale-generation', activeGenerationId: pointer?.generationId };
      }

      const prior = (await request(commands.get([generationId, command.commandId]))) as CommandRecord | undefined;
      if (prior) {
        const record = (await request(events.get([generationId, prior.seq]))) as EventRecord | undefined;
        await committed;
        if (!record) throw new CorruptGenerationError(`Command ${command.commandId} points at a missing event.`);
        return { status: 'duplicate', event: record.event };
      }

      const records = (await request(events.getAll(generationRange(generationId)))) as EventRecord[];
      const store = createInMemoryEventStore();
      for (const event of toLog(generationId, records)) store.append(event);
      const result = createEngine(store).submit(command);

      if (result.status !== 'accepted') {
        await committed;
        return result.status === 'duplicate' ? { status: 'duplicate', event: result.event } : result;
      }

      const revision = pointer.revision + 1;
      events.add({ generationId, seq: result.event.seq, event: result.event } satisfies EventRecord);
      commands.add({ generationId, commandId: command.commandId, seq: result.event.seq } satisfies CommandRecord);
      meta.put({ ...pointer, revision } satisfies ActivePointer);
      await committed;
      notice = { worldId, generationId, revision };
      return { status: 'accepted', event: result.event, revision };
    } catch (error) {
      return { status: 'failed', reason: message(error) };
    } finally {
      if (notice) notify(notice);
    }
  }

  return {
    readActive,
    submit,
    loadDemo: () => switchGeneration('load-demo'),
    resetDemo: () => switchGeneration('reset-demo'),
    startEmptyWorld: () => switchGeneration('empty'),
    loadDecayDemo: () => switchGeneration('decay-demo'),
    async listGenerations() {
      const tx = db.transaction('worlds', 'readonly');
      const worlds = (await request(tx.objectStore('worlds').getAll())) as GenerationRecord[];
      return worlds.sort((a, b) => a.createdAt - b.createdAt);
    },
    async readGeneration(generationId) {
      const tx = db.transaction('events', 'readonly');
      const records = (await request(tx.objectStore('events').getAll(generationRange(generationId)))) as EventRecord[];
      return Object.freeze(toLog(generationId, records));
    },
    onRevision(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      channel?.close();
      db.close();
    },
  };
}
