import { createDecayDemoSeed, createShowcaseSeed, DEMO_NOW } from '@entropy/core';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createMemoryWorldClient, openWorldRepository } from '../src/index';

describe('Decay demo world (demo data)', () => {
  it('opens as a new generation of kind decay-demo, keeps the previous one, and Load Demo still finds the normal demo', async () => {
    let n = 0;
    const repo = await openWorldRepository({ indexedDB: new IDBFactory(), clock: () => ++n, newId: () => `gen-${++n}` });
    const demo = await repo.loadDemo();
    const decay = await repo.loadDecayDemo();
    expect(decay.kind).toBe('decay-demo');
    expect(decay.generationId).not.toBe(demo.generationId);
    expect(decay.events).toEqual(createDecayDemoSeed());
    expect(await repo.readGeneration(demo.generationId)).toEqual(createShowcaseSeed());
    const back = await repo.loadDemo();
    expect(back).toMatchObject({ kind: 'demo', generationId: demo.generationId });
    expect((await repo.listGenerations()).map((g) => g.kind).sort()).toEqual(['decay-demo', 'demo']);
  });

  it('accepts commands in the decay demo generation like any other world', async () => {
    let n = 0;
    const repo = await openWorldRepository({ indexedDB: new IDBFactory(), clock: () => ++n, newId: () => `gen-${++n}` });
    const world = await repo.loadDecayDemo();
    const result = await repo.submit({
      worldId: world.worldId,
      generationId: world.generationId,
      command: { type: 'CompleteTask', commandId: 'c1', issuedAt: DEMO_NOW, taskId: 'decay-task-oil-bill' },
    });
    expect(result.status).toBe('accepted');
  });

  it('the memory client offers the same world', () => {
    const client = createMemoryWorldClient(undefined, () => DEMO_NOW);
    client.loadDecayDemo();
    const snapshot = client.getSnapshot();
    expect(snapshot.status === 'ready' && snapshot.kind).toBe('decay-demo');
  });
});
