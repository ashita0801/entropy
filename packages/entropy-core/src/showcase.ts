/**
 * Main showcase demo (owner request 2026-12-03): one deterministic sample life that sets up every
 * owner-checklist interaction without performing it in advance. DEMO DATA.
 *
 * Every command is submitted through the real engine, so each event passes the normal rules.
 * Times are fixed offsets before `anchor`; the app passes `demoAnchor(now)` (the load moment rounded
 * down to the hour, never earlier than `DEMO_NOW`), so the demo stays meaningful on any day, and the
 * same anchor always gives the same events. Tests use the default anchor, `DEMO_NOW`.
 *
 * Seeded on purpose, left for the visitor to do: complete the overdue bill, restore the Drifter,
 * rename / reschedule / release / complete the named tasks, use the candle and focus, protect and
 * release in the Conscious Choice, void the duplicate expense, preview and cancel a subscription.
 */
import type { Command, DomainEvent } from '@entropy/contracts';
import { DEMO_NOW } from './demo';
import { createEngine, createInMemoryEventStore, type Engine } from './engine';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** The load moment rounded down to the hour, and never earlier than `DEMO_NOW`. Pure. */
export function demoAnchor(now: number): number {
  return Math.max(DEMO_NOW, Math.floor(now / HOUR) * HOUR);
}

export const SHOWCASE_IDS = Object.freeze({
  // Subscriptions
  atelier: 'showcase-sub-atelier-pro', // expensive, older than a month: age only, not a leak
  melodies: 'showcase-sub-moonlit-melodies', // cheap, older than a month: a leak
  cloud: 'showcase-sub-starlit-cloud', // cheap, younger than a month: not yet (becomes one inside +14 days)
  gazette: 'showcase-sub-daily-gazette', // normal, recent: not a leak
  // Money
  salary: 'showcase-income-salary',
  freelance: 'showcase-income-freelance',
  rent: 'showcase-expense-rent',
  groceries: 'showcase-expense-groceries',
  coffee: 'showcase-expense-coffee',
  duplicate: 'showcase-expense-duplicate-groceries', // the one to void
  // Tasks
  reading: 'showcase-task-reading', // unscheduled, Low
  electricity: 'showcase-task-electricity-bill', // overdue, billed, High: complete it
  library: 'showcase-task-library-books', // postponed once: the Drifter to restore
  rentPaid: 'showcase-task-rent', // completed in the past (history)
  garden: 'showcase-task-garden-workshop', // future; importance changed in the past
  blog: 'showcase-task-blog-post', // rename it
  train: 'showcase-task-train-tickets', // reschedule it
  watercolour: 'showcase-task-watercolour', // release it
  report: 'showcase-task-quarterly-report', // due within 24 hours, High
  herbs: 'showcase-task-herb-garden', // complete it
  focus: 'showcase-focus-reading', // an ended past session (history only)
});

const s = SHOWCASE_IDS;

/**
 * Earlier months of the sample life (DEC-38): enough recorded history for the runway estimate, which
 * needs three complete calendar months of expenses. Every amount is an ordinary income or expense the
 * visitor can see in the Chronicle; nothing here is a number the app made up on the page.
 *
 * Placement is relative to the anchor, not to calendar dates, so it works on any load day:
 *  - salary and rent repeat every 30 days, two days apart, like the current ones at a - 30d and a - 28d;
 *  - groceries every 14 days, so every calendar month (at least 28 days) holds at least two expenses;
 *  - the earliest entry is at a - 126d + 10h, before the first instant of the earliest of the three
 *    complete months (never more than 122 days before the anchor).
 */
const GROCERIES_HISTORY_CENTS = [8_240, 11_615, 9_380, 12_090, 7_955, 10_470, 13_205, 9_030, 11_760] as const;

function historyCommands(a: number, c: (issuedAt: number, rest: Record<string, unknown>) => Command): Command[] {
  const salary = [60, 90, 120].map((days, k) =>
    c(a - days * DAY, { type: 'AddIncome', entryId: `showcase-history-salary-${k + 1}`, amountCents: 420_000, label: 'Monthly salary' }),
  );
  const rent = [58, 88, 118].map((days, k) =>
    c(a - days * DAY, { type: 'AddExpense', entryId: `showcase-history-rent-${k + 1}`, amountCents: 150_000, label: 'Rent' }),
  );
  const groceries = GROCERIES_HISTORY_CENTS.map((cents, k) =>
    c(a - (k + 1) * 14 * DAY + 10 * HOUR, { type: 'AddExpense', entryId: `showcase-history-groceries-${k + 1}`, amountCents: cents, label: 'Groceries' }),
  );
  return [...salary, ...rent, ...groceries];
}

function commands(a: number): Command[] {
  let n = 0;
  const c = (issuedAt: number, rest: Record<string, unknown>) => ({ commandId: `showcase-cmd-${String(++n).padStart(2, '0')}`, issuedAt, ...rest }) as Command;
  const current: Command[] = [
    c(a - 45 * DAY, { type: 'AddSubscription', subscriptionId: s.atelier, name: 'Atelier Pro Suite', amountCents: 125_000, cadence: 'monthly' }),
    c(a - 40 * DAY, { type: 'AddSubscription', subscriptionId: s.melodies, name: 'Moonlit Melodies', amountCents: 799, cadence: 'monthly' }),
    c(a - 30 * DAY, { type: 'AddIncome', entryId: s.salary, amountCents: 420_000, label: 'Monthly salary' }),
    c(a - 28 * DAY, { type: 'AddExpense', entryId: s.rent, amountCents: 150_000, label: 'Rent' }),
    c(a - 20 * DAY, { type: 'AddSubscription', subscriptionId: s.cloud, name: 'Starlit Cloud Storage', amountCents: 299, cadence: 'monthly' }),
    c(a - 10 * DAY, { type: 'CreateTask', taskId: s.reading, title: "Read 'The Clockmaker's Daughter'", importance: 1 }),
    c(a - 9 * DAY, { type: 'CreateTask', taskId: s.electricity, title: 'Pay the Electricity Bill', importance: 3, dueAt: a - DAY, bill: { amountCents: 8_640 } }),
    c(a - 8 * DAY, { type: 'CreateTask', taskId: s.library, title: 'Return the Library Books', importance: 2, dueAt: a + DAY }),
    c(a - 7 * DAY, { type: 'CreateTask', taskId: s.rentPaid, title: 'Pay the Rent', importance: 3, dueAt: a - 5 * DAY }),
    c(a - 6 * DAY - 2 * HOUR, { type: 'CompleteTask', taskId: s.rentPaid }),
    c(a - 6 * DAY, { type: 'StartFocusSession', sessionId: s.focus, taskId: s.reading }),
    c(a - 6 * DAY + 45 * MIN, { type: 'EndFocusSession', sessionId: s.focus }),
    c(a - 6 * DAY + HOUR, { type: 'AddIncome', entryId: s.freelance, amountCents: 65_000, label: 'Freelance illustration' }),
    c(a - 5 * DAY, { type: 'CreateTask', taskId: s.garden, title: 'Plan the Garden Workshop', importance: 1, dueAt: a + 6 * DAY }),
    c(a - 5 * DAY + HOUR, { type: 'AddSubscription', subscriptionId: s.gazette, name: 'Daily Gazette Digital', amountCents: 4_500, cadence: 'monthly' }),
    c(a - 4 * DAY, { type: 'CreateTask', taskId: s.blog, title: 'Draft the Blog Post', importance: 2, dueAt: a + 3 * DAY }),
    c(a - 4 * DAY + HOUR, { type: 'CreateTask', taskId: s.train, title: 'Book the Train Tickets', importance: 1, dueAt: a + 2 * DAY }),
    c(a - 3 * DAY, { type: 'CreateTask', taskId: s.watercolour, title: 'Learn Watercolour Basics', importance: 1 }),
    c(a - 3 * DAY + HOUR, { type: 'ChangeTaskPriority', taskId: s.garden, importance: 2 }),
    c(a - 2 * DAY, { type: 'CreateTask', taskId: s.report, title: 'Submit the Quarterly Report', importance: 3, dueAt: a + 18 * HOUR }),
    c(a - DAY, { type: 'CreateTask', taskId: s.herbs, title: 'Water the Herb Garden', importance: 1, dueAt: a + 4 * DAY }),
    c(a - DAY + HOUR, { type: 'AddExpense', entryId: s.groceries, amountCents: 6_420, label: 'Groceries' }),
    c(a - 20 * HOUR, { type: 'AddExpense', entryId: s.coffee, amountCents: 850, label: 'Coffee with Mira' }),
    c(a - 6 * HOUR, { type: 'AddExpense', entryId: s.duplicate, amountCents: 6_420, label: 'Groceries (charged twice by mistake)' }),
    c(a - 3 * HOUR, { type: 'PostponeTask', taskId: s.library }),
    c(a - HOUR, { type: 'SetMonthlyBudgetLimit', limitCents: 120_000 }),
  ];
  // The 26 current commands keep their IDs (created first); the history is created after them, then
  // everything is put in time order, because the engine rejects a command dated before the latest event.
  return [...current, ...historyCommands(a, c)].sort((x, y) => x.issuedAt - y.issuedAt);
}

/** A fresh engine holding the showcase demo. Throws if any command is rejected (a broken seed). */
export function resetShowcaseDemo(anchor: number = DEMO_NOW): Engine {
  const engine = createEngine(createInMemoryEventStore());
  for (const command of commands(anchor)) {
    const result = engine.submit(command);
    if (result.status !== 'accepted') throw new Error(`Showcase seed rejected ${command.commandId}: ${JSON.stringify(result)}`);
  }
  return engine;
}

/** The showcase demo's events, frozen. Same output for the same anchor. */
export function createShowcaseSeed(anchor: number = DEMO_NOW): readonly DomainEvent[] {
  return resetShowcaseDemo(anchor).history();
}

/** Number of events in the showcase seed: 26 current commands plus 15 of earlier history (DEC-38). */
export const SHOWCASE_EVENT_COUNT = 41;
