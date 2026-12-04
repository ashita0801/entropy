/**
 * I7 Both apps read shared events the same way (docs/INVARIANTS.md).
 *
 * Here, rather than in core, because "shared" means the real IndexedDB repository both apps use.
 * Two repository clients (a Clockspire tab and a Gilded Abyss tab) on one origin take turns
 * writing random commands. Afterwards both read the identical event log, both derive identical
 * state at every probed time, and that state equals a plain in-memory replay of the same log.
 */
import type { Command } from '@entropy/contracts';
import { stateAt } from '@entropy/core';
import fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createRepositoryWorldClient, openWorldRepository, type WorldClient } from '../src/index';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.INVARIANT_SEED ?? 20261202);
// Each run opens a fresh IndexedDB, so this property uses fewer runs than the core ones.
const RUNS = Math.max(5, Math.round(Number(env.INVARIANT_RUNS ?? 100) / 5));
const DAY = 86_400_000;
const START = Date.UTC(2026, 10, 1, 9);

const actionArb = fc.record({
  tab: fc.constantFrom('clockspire' as const, 'gilded-abyss' as const),
  kind: fc.constantFrom('task' as const, 'complete' as const, 'income' as const, 'expense' as const, 'sub' as const, 'cancel' as const),
  cents: fc.integer({ min: 100, max: 90_000 }),
  gapHours: fc.integer({ min: 0, max: 48 }),
});

const events = (c: WorldClient) => {
  const s = c.getSnapshot();
  return s.status === 'ready' ? s.events : [];
};

function command(kind: string, n: number, at: number, cents: number, client: WorldClient): Command | undefined {
  const base = { commandId: `cmd-${n}`, issuedAt: at };
  const state = stateAt(events(client), at);
  if (kind === 'task') return { ...base, type: 'CreateTask', taskId: `task-${n}`, title: `Task ${n}`, importance: 2, dueAt: at + 2 * DAY };
  if (kind === 'complete') {
    const task = state.tasks.find((t) => t.status === 'active');
    return task && { ...base, type: 'CompleteTask', taskId: task.id };
  }
  if (kind === 'sub') return { ...base, type: 'AddSubscription', subscriptionId: `sub-${n}`, name: `Sub ${n}`, amountCents: cents, cadence: 'monthly' };
  if (kind === 'cancel') {
    const sub = state.budget.subscriptions.find((s) => s.status === 'active');
    return sub && { ...base, type: 'CancelSubscription', subscriptionId: sub.id };
  }
  return { ...base, type: kind === 'income' ? 'AddIncome' : 'AddExpense', entryId: `entry-${n}`, amountCents: cents, label: `Entry ${n}` };
}

describe('I7 Both apps read shared events the same way', () => {
  it('two tabs writing in turns to one shared world read the same log and derive the same state as a plain replay', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(actionArb, { minLength: 1, maxLength: 15 }), async (actions) => {
        const indexedDB = new IDBFactory();
        let n = 0;
        const open = () => createRepositoryWorldClient(openWorldRepository({ indexedDB, clock: () => ++n, newId: () => `gen-${++n}` }));
        const tabs = { clockspire: open(), 'gilded-abyss': open() };
        await tabs.clockspire.refresh();
        await tabs.clockspire.startEmptyWorld();
        let at = START;
        let i = 0;
        for (const action of actions) {
          at += action.gapHours * 3_600_000;
          const tab = tabs[action.tab];
          await tab.refresh();
          const next = command(action.kind, i++, at, action.cents, tab);
          if (next) await tab.submit(next);
        }
        await tabs.clockspire.refresh();
        await tabs['gilded-abyss'].refresh();
        const a = events(tabs.clockspire);
        const b = events(tabs['gilded-abyss']);
        expect(JSON.stringify(b)).toBe(JSON.stringify(a));
        expect(a.map((e) => e.seq)).toEqual(a.map((_, k) => k));
        const plain = JSON.parse(JSON.stringify(a)) as typeof a;
        for (const t of [START - 1, START, at, at + 35 * DAY]) {
          expect(stateAt(b, t)).toEqual(stateAt(a, t));
          expect(stateAt(a, t)).toEqual(stateAt(plain, t));
        }
      }),
      { seed: SEED, numRuns: RUNS },
    );
  }, 120_000);
});
