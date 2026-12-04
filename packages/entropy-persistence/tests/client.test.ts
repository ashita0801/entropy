import { createShowcaseSeed, DEMO_NOW } from '@entropy/core';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createMemoryWorldClient, createRepositoryWorldClient, openWorldRepository, type WorldClient } from '../src/index';

const task = (commandId: string) =>
  ({ type: 'CreateTask', commandId, issuedAt: DEMO_NOW, taskId: `t-${commandId}`, title: 'Task', importance: 2 }) as const;

async function settled(client: WorldClient, predicate: (c: WorldClient) => boolean) {
  for (let i = 0; i < 50 && !predicate(client); i += 1) await new Promise((r) => setTimeout(r, 5));
  expect(predicate(client)).toBe(true);
}
const ready = (c: WorldClient) => c.getSnapshot().status === 'ready';
const events = (c: WorldClient) => {
  const s = c.getSnapshot();
  return s.status === 'ready' ? s.events : [];
};

describe('memory client', () => {
  it('is synchronous, keeps snapshot identity until a change, and resets to the seed', () => {
    const client = createMemoryWorldClient(undefined, () => DEMO_NOW);
    const first = client.getSnapshot();
    expect(client.getSnapshot()).toBe(first);
    expect(client.submit(task('a'))).toMatchObject({ status: 'accepted' });
    expect(client.getSnapshot()).not.toBe(first);
    expect(client.submit(task('a'))).toMatchObject({ status: 'duplicate' });
    client.resetDemo();
    expect(events(client)).toEqual(createShowcaseSeed());
    client.loadDemo();
    expect(events(client)).toEqual(createShowcaseSeed());
  });
});

describe('repository client', () => {
  function site() {
    const indexedDB = new IDBFactory();
    let n = 0;
    return () => createRepositoryWorldClient(openWorldRepository({ indexedDB, clock: () => ++n, newId: () => `gen-${++n}` }));
  }

  it('starts with no world, loads the demo, and persists accepted commands', async () => {
    const client = site()();
    await settled(client, (c) => c.getSnapshot().status === 'no-world');
    await client.loadDemo();
    expect(events(client)).toEqual(createShowcaseSeed());
    expect(await client.submit(task('a'))).toMatchObject({ status: 'accepted' });
    expect(events(client)).toHaveLength(createShowcaseSeed().length + 1);
  });

  it('a stale tab is told so, reconciles to the new generation, and nothing is appended', async () => {
    const open = site();
    const tabA = open();
    const tabB = open();
    await settled(tabA, (c) => c.getSnapshot().status === 'no-world');
    await tabA.loadDemo();
    // No channel here: Tab B catches up the way a focus or visibility re-read does.
    await tabB.refresh();
    await settled(tabB, ready);
    const g1 = tabA.getSnapshot();
    await tabB.resetDemo();
    // Without a channel, Tab A still shows G1 until it submits or refreshes.
    expect(tabA.getSnapshot()).toBe(g1);
    const result = await tabA.submit(task('stale'));
    expect(result.status).toBe('stale-generation');
    const now = tabA.getSnapshot();
    expect(now.status === 'ready' && g1.status === 'ready' && now.generationId !== g1.generationId).toBe(true);
    expect(events(tabA)).toEqual(createShowcaseSeed());
  });
});
