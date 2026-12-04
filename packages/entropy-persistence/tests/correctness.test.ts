/**
 * Correctness property 7 of the Kiro spec `.kiro/specs/correctness/` (design.md, section
 * "Correctness properties"). Here, not in core, because world generations exist only in the real
 * IndexedDB repository both apps use (fake-indexeddb in tests).
 *
 * Two connections on one origin act as two tabs. Tab B switches worlds (Load Demo, Reset Demo,
 * Start Empty World, Load Decay Demo); tab A keeps submitting commands prepared on whichever
 * generation it last read. Reproducible: seed `INVARIANT_SEED` (default 20261202); fewer runs than
 * the core properties because each run opens a fresh database.
 */
import { DEMO_NOW } from '@entropy/core';
import fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LOCAL_WORLD_ID, openWorldRepository, type WorldRepository } from '../src/index';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.INVARIANT_SEED ?? 20261202);
const RUNS = Math.max(5, Math.round(Number(env.INVARIANT_RUNS ?? 100) / 5));
const HOUR = 3_600_000;

type Action =
  | { k: 'switch'; mode: 'loadDemo' | 'resetDemo' | 'startEmptyWorld' | 'loadDecayDemo' }
  | { k: 'read' }
  | { k: 'submit'; pick: number }
  | { k: 'submitUnknown' };

const actionArb: fc.Arbitrary<Action> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ k: fc.constant('switch' as const), mode: fc.constantFrom('loadDemo' as const, 'resetDemo' as const, 'startEmptyWorld' as const, 'loadDecayDemo' as const) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('read' as const) }) },
  { weight: 4, arbitrary: fc.record({ k: fc.constant('submit' as const), pick: fc.nat({ max: 20 }) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('submitUnknown' as const) }) },
);

/** Every generation's events, by ID, as JSON: the whole stored history of the origin. */
async function everything(repo: WorldRepository): Promise<Map<string, string>> {
  const all = new Map<string, string>();
  for (const g of await repo.listGenerations()) all.set(g.generationId, JSON.stringify(await repo.readGeneration(g.generationId)));
  return all;
}

describe('Property 7 (validates R7.1, R7.2, R7.3): stale generations', () => {
  it('Property 7 (validates R7.1, R7.2, R7.3): a command prepared on an out-of-date world generation is never stored', async () => {
    let staleChecked = 0;
    let acceptedChecked = 0;
    await fc.assert(
      fc.asyncProperty(fc.array(actionArb, { minLength: 1, maxLength: 14 }), async (actions) => {
        const indexedDB = new IDBFactory();
        let id = 0;
        const open = () => openWorldRepository({ indexedDB, clock: () => DEMO_NOW + ++id, newId: () => `gen-${++id}` });
        const tabA = await open();
        const tabB = await open();
        await tabB.loadDemo();
        /** Generations tab A has read, newest last; its commands are prepared on one of them. */
        const known: string[] = [(await tabA.readActive())!.generationId];
        let n = 0;
        for (const action of actions) {
          if (action.k === 'switch') {
            await tabB[action.mode]();
            continue;
          }
          if (action.k === 'read') {
            known.push((await tabA.readActive())!.generationId);
            continue;
          }
          const generationId = action.k === 'submitUnknown' ? 'gen-never-created' : known[action.pick % known.length]!;
          const commandId = `a-${++n}`;
          const envelope = {
            worldId: LOCAL_WORLD_ID,
            generationId,
            // Later than every seeded event, so only the generation can make it fail.
            command: { type: 'CreateTask', commandId, issuedAt: DEMO_NOW + n * HOUR, taskId: `task-${commandId}`, title: `Task ${n}`, importance: 2 },
          };
          const activeBefore = (await tabB.readActive())!.generationId;
          const before = await everything(tabB);
          const result = await tabA.submit(envelope);
          const after = await everything(tabB);
          if (generationId !== activeBefore) {
            // R7.1: rejected as stale, naming the active generation.
            expect(result).toEqual({ status: 'stale-generation', activeGenerationId: activeBefore });
            // R7.2: nothing stored anywhere: every generation's history is byte-identical.
            expect(after).toEqual(before);
            // R7.3: the command ID is not recorded, so the same command sent to the active world is
            // a new command (accepted), not a duplicate of something stored.
            for (const log of after.values()) expect(log.includes(`"commandId":"${commandId}"`)).toBe(false);
            const retry = await tabA.submit({ ...envelope, generationId: activeBefore });
            expect(retry.status).toBe('accepted');
            staleChecked += 1;
          } else {
            expect(result.status).toBe('accepted');
            expect(JSON.parse(after.get(generationId)!)).toHaveLength(JSON.parse(before.get(generationId)!).length + 1);
            acceptedChecked += 1;
          }
        }
        tabA.close();
        tabB.close();
      }),
      { seed: SEED, numRuns: RUNS },
    );
    // Coverage guard: both stale and current-generation submits were really tried.
    expect(staleChecked).toBeGreaterThan(0);
    expect(acceptedChecked).toBeGreaterThan(0);
  }, 180_000);
});
