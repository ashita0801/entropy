import { createShowcaseSeed, DEMO_NOW, SHOWCASE_IDS } from '@entropy/core';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LOCAL_WORLD_ID, openWorldRepository, type ChannelLike, type RevisionNotice, type WorldRepository } from '../src/index';

const DAY = 24 * 60 * 60 * 1000;
/** Events in the showcase demo seed; each accepted command adds one. */
const SEED = createShowcaseSeed().length;

/** One fake browser origin. Each `tab()` is a separate connection, as two real tabs would be. */
function origin() {
  const indexedDB = new IDBFactory();
  let id = 0;
  const channels = new Set<{ deliver: (data: unknown) => void }>();
  const openChannel = (): ChannelLike => {
    const listeners: ((event: MessageEvent) => void)[] = [];
    const self = { deliver: (data: unknown) => listeners.forEach((l) => l({ data } as MessageEvent)) };
    channels.add(self);
    return {
      postMessage: (data) => channels.forEach((c) => c !== self && c.deliver(data)),
      addEventListener: (_type, listener) => listeners.push(listener),
      close: () => channels.delete(self),
    };
  };
  const tab = (options: { channel?: boolean } = {}) =>
    openWorldRepository({
      indexedDB,
      clock: () => DEMO_NOW + ++id,
      newId: () => `gen-${++id}`,
      ...(options.channel === false ? {} : { openChannel }),
    });
  return { tab };
}

const createTask = (generationId: string, commandId: string, title = 'Task') => ({
  worldId: LOCAL_WORLD_ID,
  generationId,
  command: { type: 'CreateTask', commandId, issuedAt: DEMO_NOW, taskId: `task-${commandId}`, title, importance: 2 },
});

async function demo(repo: WorldRepository) {
  const active = await repo.loadDemo();
  return active.generationId;
}

describe('world lifecycle', () => {
  it('has no active world until the visitor loads one', async () => {
    const repo = await origin().tab();
    expect(await repo.readActive()).toBeUndefined();
  });

  it('Load Demo creates the seeded demo once, then reopens it without reseeding', async () => {
    const repo = await origin().tab();
    const first = await repo.loadDemo();
    expect(first).toMatchObject({ kind: 'demo', events: createShowcaseSeed() });
    await repo.submit(createTask(first.generationId, 'c1'));
    const again = await repo.loadDemo();
    expect(again.generationId).toBe(first.generationId);
    expect(again.events).toHaveLength(SEED + 1);
    expect(await repo.listGenerations()).toHaveLength(1);
  });

  it('Load Demo from an empty world reopens the latest demo rather than creating another', async () => {
    const repo = await origin().tab();
    const demoGen = await demo(repo);
    await repo.startEmptyWorld();
    expect((await repo.loadDemo()).generationId).toBe(demoGen);
    expect(await repo.listGenerations()).toHaveLength(2);
  });

  it('Reset Demo creates a fresh identical generation and leaves the old one unchanged', async () => {
    const repo = await origin().tab();
    const g1 = await demo(repo);
    await repo.submit(createTask(g1, 'c1'));
    const before = await repo.readGeneration(g1);
    const g2 = await repo.resetDemo();
    expect(g2.generationId).not.toBe(g1);
    expect(g2.events).toEqual(createShowcaseSeed());
    expect(await repo.readGeneration(g1)).toEqual(before);
    expect(await repo.listGenerations()).toHaveLength(2);
  });

  it('Start Empty World stays empty', async () => {
    const repo = await origin().tab();
    const empty = await repo.startEmptyWorld();
    expect(empty).toMatchObject({ kind: 'empty', events: [] });
    expect((await repo.readActive())?.events).toEqual([]);
  });

  it('reload (a new connection) preserves the active history', async () => {
    const site = origin();
    const tabA = await site.tab();
    const g = await demo(tabA);
    await tabA.submit(createTask(g, 'c1'));
    tabA.close();
    const reloaded = await site.tab();
    expect((await reloaded.readActive())?.events).toHaveLength(SEED + 1);
  });
});

describe('command outcomes', () => {
  it('accepted appends exactly one event; duplicate and rejected append none', async () => {
    const repo = await origin().tab();
    const g = await demo(repo);
    const accepted = await repo.submit(createTask(g, 'c1'));
    expect(accepted.status).toBe('accepted');
    const duplicate = await repo.submit(createTask(g, 'c1'));
    expect(duplicate.status).toBe('duplicate');
    if (accepted.status === 'accepted' && duplicate.status === 'duplicate') expect(duplicate.event).toEqual(accepted.event);
    const rejected = await repo.submit({ ...createTask(g, 'c2'), command: { ...createTask(g, 'c2').command, taskId: 'task-c1' } });
    expect(rejected.status).toBe('rejected');
    expect((await repo.readActive())?.events).toHaveLength(SEED + 1);
  });

  it('rejects an envelope without generation identity', async () => {
    const repo = await origin().tab();
    await demo(repo);
    const { generationId: _omit, ...noGeneration } = createTask('x', 'c1');
    expect((await repo.submit(noGeneration)).status).toBe('rejected');
  });

  it('runs the approved postpone and restore commands through storage', async () => {
    const repo = await origin().tab();
    const g = await demo(repo);
    const envelope = (command: object) => ({ worldId: LOCAL_WORLD_ID, generationId: g, command });
    const postponed = await repo.submit(envelope({ type: 'PostponeTask', commandId: 'p1', issuedAt: DEMO_NOW, taskId: SHOWCASE_IDS.train }));
    if (postponed.status !== 'accepted') throw new Error(postponed.status);
    expect(postponed.event.payload).toEqual({ previousDueAt: DEMO_NOW + 2 * DAY, newDueAt: DEMO_NOW + 3 * DAY });
    const restored = await repo.submit(
      envelope({ type: 'RestoreTaskPostponement', commandId: 'r1', issuedAt: DEMO_NOW, taskId: SHOWCASE_IDS.train, postponementEventId: postponed.event.id }),
    );
    expect(restored.status).toBe('accepted');
  });
});

describe('concurrency across tabs', () => {
  it('concurrent commands from two tabs get unique, contiguous sequence numbers', async () => {
    const site = origin();
    const [tabA, tabB] = await Promise.all([site.tab(), site.tab()]);
    const g = await demo(tabA);
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? tabA : tabB).submit(createTask(g, `c${i}`))),
    );
    expect(results.every((r) => r.status === 'accepted')).toBe(true);
    const events = (await tabB.readActive())!.events;
    expect(events.map((e) => e.seq)).toEqual(Array.from({ length: SEED + 10 }, (_, i) => i));
  });

  it('the same command ID submitted concurrently from two tabs appends once', async () => {
    const site = origin();
    const [tabA, tabB] = await Promise.all([site.tab(), site.tab()]);
    const g = await demo(tabA);
    const results = await Promise.all([tabA.submit(createTask(g, 'same')), tabB.submit(createTask(g, 'same'))]);
    expect(results.map((r) => r.status).sort()).toEqual(['accepted', 'duplicate']);
    expect((await tabA.readActive())!.events).toHaveLength(SEED + 1);
  });

  it('mandatory: a command prepared on G1 is rejected as stale after another tab resets to G2', async () => {
    const site = origin();
    const tabA = await site.tab();
    const tabB = await site.tab();
    // 1. Tab A is on G1.
    const g1 = await demo(tabA);
    // 2. Tab A prepares a valid command carrying G1.
    const prepared = createTask(g1, 'prepared-in-a', 'Prepared in Tab A');
    // 3. Tab B explicitly resets the demo, activating G2.
    const g2 = (await tabB.resetDemo()).generationId;
    expect(g2).not.toBe(g1);
    // 4-5. Tab A submits; the repository rejects it as stale.
    const result = await tabA.submit(prepared);
    expect(result).toEqual({ status: 'stale-generation', activeGenerationId: g2 });
    // 6. No event from that command is in G2 (or G1).
    expect(await tabA.readGeneration(g2)).toEqual(createShowcaseSeed());
    expect((await tabA.readGeneration(g1)).some((e) => e.commandId === 'prepared-in-a')).toBe(false);
    // 7. Tab A reconciles to G2 and works without corruption or duplication.
    const reconciled = await tabA.readActive();
    expect(reconciled?.generationId).toBe(g2);
    const retry = await tabA.submit(createTask(g2, 'after-reconcile'));
    expect(retry.status).toBe('accepted');
    expect((await tabB.readActive())!.events.map((e) => e.seq)).toEqual(Array.from({ length: SEED + 1 }, (_, i) => i));
  });

  it('a reset racing a submit never lands the old command in the new generation', async () => {
    const site = origin();
    const [tabA, tabB] = await Promise.all([site.tab(), site.tab()]);
    const g1 = await demo(tabA);
    const [submitted, reset] = await Promise.all([tabA.submit(createTask(g1, 'race')), tabB.resetDemo()]);
    expect(['accepted', 'stale-generation']).toContain(submitted.status);
    expect((await tabB.readGeneration(reset.generationId)).some((e) => e.commandId === 'race')).toBe(false);
  });
});

describe('notifications and failure', () => {
  it('sends revision hints to other tabs; readers still read storage', async () => {
    const site = origin();
    const [tabA, tabB] = await Promise.all([site.tab(), site.tab()]);
    const seen: RevisionNotice[] = [];
    tabB.onRevision((notice) => seen.push(notice));
    const g = await demo(tabA);
    await tabA.submit(createTask(g, 'c1'));
    expect(seen.map((n) => n.revision)).toEqual([1, 2]);
    expect((await tabB.readActive())?.revision).toBe(2);
  });

  it('a missed hint is recovered by reading storage (no channel at all)', async () => {
    const site = origin();
    const tabA = await site.tab({ channel: false });
    const tabB = await site.tab({ channel: false });
    const g = await demo(tabA);
    await tabA.submit(createTask(g, 'c1'));
    expect((await tabB.readActive())?.events).toHaveLength(SEED + 1);
  });

  it('a failed reset leaves the active world unchanged', async () => {
    const indexedDB = new IDBFactory();
    const repo = await openWorldRepository({ indexedDB, clock: () => 0, newId: () => 'fixed-generation-id' });
    const g1 = (await repo.loadDemo()).generationId;
    // The next generation ID collides with an existing one, so `worlds.add` fails and the transaction aborts.
    await expect(repo.resetDemo()).rejects.toThrow();
    expect((await repo.readActive())?.generationId).toBe(g1);
    expect(await repo.listGenerations()).toHaveLength(1);
  });
});
