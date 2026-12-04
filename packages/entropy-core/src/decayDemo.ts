/**
 * Decay demo seed (owner request 2026-12-03). DEMO DATA: a second deterministic world, separate
 * from the owner-approved seven-event demo, made so the Decay can be seen inside the Observatory's
 * +14-day range from `DEMO_NOW` (1 December 2026, 12:00 UTC).
 *
 * Built by submitting fixed commands to a fresh engine, so every event is validated by the real
 * decision rules. Nothing here is a hard-coded decay level: `decayOf` derives it from these events.
 *
 * What happens if nothing changes (all from the recorded rules):
 * - Now: one task already postponed (Clockspire level 1, caption only); Gilded Abyss already over its
 *   60.00 monthly budget (level 1).
 * - +2 days: "Return the Archive Keys" is overdue. +4 days: the billed "Pay the Lantern Oil Bill" is
 *   overdue (projected late fee). +6 days: "Draft the Chapter of the Turning" is overdue.
 * - +10 days: "Midnight Archive Pass" becomes a leak (one calendar month since added, under the
 *   cost limit). +12 days: "Gloomforge Cloud Vault" too.
 * Recovery to try: complete "Pay the Lantern Oil Bill" and cancel a leaking contract at Now, then
 * slide forward again.
 */
import type { Command, DomainEvent } from '@entropy/contracts';
import { DEMO_NOW } from './demo';
import { createEngine, createInMemoryEventStore, type Engine } from './engine';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export const DECAY_DEMO_IDS = Object.freeze({
  income: 'decay-income-wages',
  archivePass: 'decay-subscription-archive-pass',
  vault: 'decay-subscription-cloud-vault',
  oilBill: 'decay-task-oil-bill',
  chapter: 'decay-task-chapter',
  keys: 'decay-task-archive-keys',
  ink: 'decay-expense-ink',
});

const ids = DECAY_DEMO_IDS;
/**
 * Offsets from `a`, the anchor (the load hour; `DEMO_NOW` in tests). The budget limit, 60.00, is
 * already exceeded: 35.00 of ink recorded at the anchor (so always inside its UTC month) plus 33.99
 * of subscriptions. Owner request 2026-12-03: the Decay demo includes an exceeded budget.
 */
const commands = (a: number): readonly Command[] => [
  { type: 'AddIncome', commandId: 'decay-cmd-01', issuedAt: a - 20 * DAY, entryId: ids.income, amountCents: 240_000, label: "Lantern-keeper's wages" },
  { type: 'AddSubscription', commandId: 'decay-cmd-02', issuedAt: a - 20 * DAY, subscriptionId: ids.archivePass, name: 'Midnight Archive Pass', amountCents: 999, cadence: 'monthly' },
  { type: 'AddSubscription', commandId: 'decay-cmd-03', issuedAt: a - 18 * DAY, subscriptionId: ids.vault, name: 'Gloomforge Cloud Vault', amountCents: 2_400, cadence: 'monthly' },
  { type: 'CreateTask', commandId: 'decay-cmd-04', issuedAt: a - 10 * DAY, taskId: ids.oilBill, title: 'Pay the Lantern Oil Bill', importance: 3, dueAt: a + 4 * DAY, bill: { amountCents: 4_500 } },
  { type: 'CreateTask', commandId: 'decay-cmd-05', issuedAt: a - 9 * DAY, taskId: ids.chapter, title: 'Draft the Chapter of the Turning', importance: 2, dueAt: a + 6 * DAY },
  { type: 'CreateTask', commandId: 'decay-cmd-06', issuedAt: a - 8 * DAY, taskId: ids.keys, title: 'Return the Archive Keys', importance: 2, dueAt: a + 1 * DAY },
  { type: 'PostponeTask', commandId: 'decay-cmd-07', issuedAt: a - HOUR, taskId: ids.keys },
  { type: 'SetMonthlyBudgetLimit', commandId: 'decay-cmd-08', issuedAt: a - HOUR, limitCents: 6_000 },
  { type: 'AddExpense', commandId: 'decay-cmd-09', issuedAt: a, entryId: ids.ink, amountCents: 3_500, label: 'Candles and ink' },
];

/** A fresh engine holding the decay demo. Throws if any command is rejected (a broken seed). */
export function resetDecayDemo(anchor: number = DEMO_NOW): Engine {
  const engine = createEngine(createInMemoryEventStore());
  for (const command of commands(anchor)) {
    const result = engine.submit(command);
    if (result.status !== 'accepted') throw new Error(`Decay demo seed rejected ${command.commandId}: ${JSON.stringify(result)}`);
  }
  return engine;
}

/** The decay demo's events, `seq` 0 to 8, frozen. Same output on every call. */
export function createDecayDemoSeed(anchor: number = DEMO_NOW): readonly DomainEvent[] {
  return resetDecayDemo(anchor).history();
}
