/**
 * Repository edge cases (added 2026-12-04, docs/TEST_PLAN.md): commands before any world exists,
 * wrong world identity, malformed envelopes, command IDs across generations, revisions, and which
 * world each lifecycle button opens from each starting point. Rules from `src/repository.ts`.
 */
import { createDecayDemoSeed, createShowcaseSeed, demoAnchor, DEMO_NOW } from '@entropy/core';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LOCAL_WORLD_ID, openWorldRepository } from '../src/index';

const HOUR = 3_600_000;

async function repo(clock: () => number = () => DEMO_NOW) {
  let id = 0;
  return openWorldRepository({ indexedDB: new IDBFactory(), clock, newId: () => `gen-${++id}` });
}

const createTask = (generationId: string, commandId: string, worldId: string = LOCAL_WORLD_ID) => ({
  worldId,
  generationId,
  command: { type: 'CreateTask', commandId, issuedAt: DEMO_NOW + HOUR, taskId: `task-${commandId}`, title: 'Task', importance: 2 },
});

describe('commands that cannot apply', () => {
  it('a command before any world exists is stale, with no active generation, and creates nothing', async () => {
    const r = await repo();
    expect(await r.submit(createTask('gen-1', 'c1'))).toEqual({ status: 'stale-generation', activeGenerationId: undefined });
    expect(await r.readActive()).toBeUndefined();
    expect(await r.listGenerations()).toHaveLength(0);
  });

  it('the right generation with the wrong world ID is stale and writes nothing', async () => {
    const r = await repo();
    const g = (await r.loadDemo()).generationId;
    const before = await r.readGeneration(g);
    expect(await r.submit(createTask(g, 'c1', 'some-other-world'))).toEqual({ status: 'stale-generation', activeGenerationId: g });
    expect(await r.readGeneration(g)).toEqual(before);
  });

  it.each([
    ['no command', { worldId: LOCAL_WORLD_ID, generationId: 'g' }],
    ['an extra field', { ...createTask('g', 'c1'), extra: true }],
    ['an invalid command inside', { worldId: LOCAL_WORLD_ID, generationId: 'g', command: { type: 'CreateTask', commandId: 'c', issuedAt: -1 } }],
    ['not an object', 'CreateTask'],
  ])('a malformed envelope (%s) is rejected', async (_name, envelope) => {
    const r = await repo();
    await r.loadDemo();
    expect((await r.submit(envelope)).status).toBe('rejected');
  });

  it('an engine rejection writes nothing and does not move the revision', async () => {
    const r = await repo();
    const active = await r.loadDemo();
    const result = await r.submit({
      worldId: LOCAL_WORLD_ID,
      generationId: active.generationId,
      command: { type: 'CompleteTask', commandId: 'c1', issuedAt: DEMO_NOW + HOUR, taskId: 'no-such-task' },
    });
    expect(result.status).toBe('rejected');
    const after = await r.readActive();
    expect(after?.revision).toBe(active.revision);
    expect(after?.events).toHaveLength(active.events.length);
  });
});

describe('command IDs and revisions', () => {
  it('each accepted command moves the revision by exactly one; a duplicate does not move it', async () => {
    const r = await repo();
    const g = (await r.loadDemo()).generationId;
    const start = (await r.readActive())!.revision;
    const first = await r.submit(createTask(g, 'c1'));
    expect(first).toMatchObject({ status: 'accepted', revision: start + 1 });
    expect((await r.submit(createTask(g, 'c1'))).status).toBe('duplicate');
    expect((await r.readActive())!.revision).toBe(start + 1);
  });

  it('command IDs are remembered per world: after a reset, the same command ID is a new command in the new world', async () => {
    const r = await repo();
    const g1 = (await r.loadDemo()).generationId;
    expect((await r.submit(createTask(g1, 'same'))).status).toBe('accepted');
    const g2 = (await r.resetDemo()).generationId;
    expect((await r.submit(createTask(g2, 'same'))).status).toBe('accepted');
    expect((await r.readGeneration(g1)).filter((e) => e.commandId === 'same')).toHaveLength(1);
    expect((await r.readGeneration(g2)).filter((e) => e.commandId === 'same')).toHaveLength(1);
  });
});

describe('which world each button opens', () => {
  it('Reset Demo from an empty world creates a Main Demo (the repository has no "previous demo" to restore)', async () => {
    const r = await repo();
    await r.startEmptyWorld();
    const reset = await r.resetDemo();
    expect(reset.kind).toBe('demo');
    expect(reset.events).toEqual(createShowcaseSeed(demoAnchor(DEMO_NOW)));
  });

  it('Load Demo from the Decay Demo reopens the existing Main Demo, keeping its changes', async () => {
    const r = await repo();
    const main = await r.loadDemo();
    await r.submit(createTask(main.generationId, 'kept'));
    await r.loadDecayDemo();
    const back = await r.loadDemo();
    expect(back.generationId).toBe(main.generationId);
    expect(back.events.some((e) => e.commandId === 'kept')).toBe(true);
  });

  it('Load Demo with only a Decay Demo in storage creates a new Main Demo', async () => {
    const r = await repo();
    await r.loadDecayDemo();
    const main = await r.loadDemo();
    expect(main.kind).toBe('demo');
    expect(await r.listGenerations()).toHaveLength(2);
  });

  it('Load Decay Demo always opens a fresh Decay Demo, and keeps the earlier one unchanged', async () => {
    const r = await repo();
    const d1 = await r.loadDecayDemo();
    const d2 = await r.loadDecayDemo();
    expect(d2.generationId).not.toBe(d1.generationId);
    expect(d2.kind).toBe('decay-demo');
    expect(await r.readGeneration(d1.generationId)).toEqual(d1.events);
  });

  it('demo worlds are anchored to the load hour: a load at 17:42 seeds from 17:00', async () => {
    const loadAt = DEMO_NOW + 5 * HOUR + 42 * 60_000;
    const r = await repo(() => loadAt);
    expect((await r.loadDemo()).events).toEqual(createShowcaseSeed(DEMO_NOW + 5 * HOUR));
    expect((await r.loadDecayDemo()).events).toEqual(createDecayDemoSeed(DEMO_NOW + 5 * HOUR));
  });

  it('a clock earlier than DEMO_NOW still seeds from DEMO_NOW', async () => {
    const r = await repo(() => DEMO_NOW - 30 * 24 * HOUR);
    expect((await r.loadDemo()).events).toEqual(createShowcaseSeed(DEMO_NOW));
  });
});
