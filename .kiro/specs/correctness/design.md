# Design Document

## Overview

Each requirement in `requirements.md` becomes one property-based test (fast-check 4.11, Vitest). Every property drives the real command path: `createEngine(createInMemoryEventStore()).submit` (Zod schema, `decide`, the append-only store) in core, and `openWorldRepository` on fake-indexeddb in persistence. Expected values come from small independent oracles that read the raw event log; they never call the function under test.

No application, engine, contract or persistence source changes. New files only:

| File | Holds |
|---|---|
| `packages/entropy-core/tests/correctness.test.ts` | Properties 1 to 6 |
| `packages/entropy-persistence/tests/correctness.test.ts` | Property 7 (needs world generations, which exist only in the repository) |

## Generators

- **Random histories:** `stepsArb` and `build` from `packages/entropy-core/tests/invariantSteps.ts`, unchanged. Each run is 1 to 40 random but valid actions over every command type, with 0 to 72 hours between them, including repeated command IDs. Probe times: `probes(built)` (before anything, each command time, half an hour later, 40 days after the end).
- **Load times (Property 1):** any epoch millisecond from 1970 to 2100, plus a second time in the same hour.
- **Leak boundaries (Property 3):** one extra subscription added after the random history, costing 99,999, 100,000 or 100,001 cents (or any amount up to 300,000), optionally cancelled 0 to 60 days later, probed 1 ms before, at, and 1 ms after one calendar month.
- **Exact undo (Property 5b):** one task after the random history, postponed one to three times (0 to 48 hours apart), the latest restored 0 to 96 hours later, compared with a second engine that never had that postponement.
- **Restorations (Property 5, first version; kept for 5a):** up to three extra tasks, billed or not, each due 1 to 72 hours after creation and postponed 0 to 96 hours after creation, so a postponement can come before or after the due time. Added because random histories alone rarely made a restorable postponement whose original due time had passed (found during this work: the first version of Property 5 passed without reaching that case).
- **Policy sets (Property 6):** every field drawn from `POLICY_FIELD_LIMITS`.
- **Lifecycle actions (Property 7):** 1 to 14 of: tab B switches world (Load Demo, Reset Demo, Start Empty World, Load Decay Demo); tab A re-reads the active world; tab A submits a command prepared on any generation it has read; tab A submits for a generation that never existed.

Seed `INVARIANT_SEED` (default 20261202). Runs `INVARIANT_RUNS` (default 100; Property 7 uses a fifth, at least 5, because each run opens a fresh database).

**Coverage guards.** A property that never meets its interesting case passes without proving anything. Properties 3, 4, 5 and 7 therefore count what they checked and fail if a case never occurred: Property 3, both leak and non-leak; Property 4, at least one voided entry; Property 5a, complete, cancel and void each accepted at least once; Property 5b, both an original due date still ahead and one already passed at the restore; Property 7, both stale and current-generation submits.

## Correctness properties

1. **Property 1: demo seeds load at any time** (validates R1.1, R1.2, R1.3). For any load time, `resetShowcaseDemo(demoAnchor(t))` holds 26 events and `resetDecayDemo(demoAnchor(t))` holds 9. Both functions throw on any rejected command, so the counts prove that every command was accepted. A second time in the same hour gives the same anchor and byte-identical seeds. The anchor equals `max(DEMO_NOW, floor(t / hour) * hour)`, and no seeded event is dated after it.
2. **Property 2: budget total** (validates R2.1, R2.2). At every probe time T, `monthlyBudget(stateAt(T)).committedCents` equals the oracle: `ExpenseAdded` amounts from the start of T's UTC month up to T that are not voided at T, plus the amounts of subscriptions active at T. `over` is true exactly when a limit exists at T (the latest by `occurredAt`, then `seq`) and the total is greater than it.
3. **Property 3: leak classification** (validates R3.1, R3.2). For every subscription at every probe time, `isLeak` equals: active at T, amount at most 100,000 cents, and T at or after the oracle's one-calendar-month date (computed separately with `Date.UTC`, the day clamped).
4. **Property 4: voided entries** (validates R4.1, R4.2, R4.3). `recordedBalanceCents` equals non-voided income minus non-voided expenses. The monthly budget's `recordedExpenseCents` leaves out voided expenses. Every voided target event is still in the history, the state still lists its entry with `voided: true`, and the number of listed entries equals the number of ledger events.
5. **Property 5a: genuine resolution never raises the Decay** (validates R5.1, R5.2). `decayOf(state, realm).level` is an integer from 0 to 4 at every probe time in both realms. For every complete, cancel and void command the state allows at time T, the command is tried on a copy of the engine. If it is accepted, neither realm's level at T may be higher afterwards. Restore is excluded (owner decision 2026-12-04).
5b. **Property 5b: Restore is an exact undo** (validates R5.3). Two engines get the same random history and the same new task (billed or not, due 1 to 72 hours after creation). The first gets one to three postponements, then a restore of the latest at 0 to 96 hours after it; the second gets the same postponements except the latest, and no restore. At the restore time, 1 ms later, 1 ms either side of the restored due date and up to three later times, the task's full derived view (`dueAt`, `overdue`, `scheduleChanges`, `postponementCount`, `restorablePostponementId`, status, bill) and `decayOf` for both realms are equal in the two engines. Both the postponement and the restoration events remain in the first engine's history. Coverage guard: runs where the original due date was still ahead at the restore and runs where it had already passed must both occur.
6. **Property 6: policy replay is read-only** (validates R6.1, R6.2). After `replayUnderPolicy` and `diffReplays` at every probe time, under the recorded policies and a random valid set, `engine.history()` is the same array with the same JSON, and the next accepted command gets `seq` equal to the old length.
7. **Property 7: stale generations** (validates R7.1, R7.2, R7.3). Whenever tab A submits for a generation that is not active at that moment, the result is `{ status: 'stale-generation', activeGenerationId }`, every generation's stored events (`listGenerations` and `readGeneration`) are byte-identical before and after, the command ID appears in no generation, and the same command sent to the active generation is then accepted. Submits for the active generation are accepted and add exactly one event.

## Results

### Current (2026-12-04 10:44 IST, after the owner decision)

All properties pass: 1, 2, 3, 4, 5a, 5b, 6 (100 runs each, seed 20261202) and 7 (20 runs). Properties 5a and 5b also pass at 1,000 runs with seed 7 (`INVARIANT_RUNS=1000 INVARIANT_SEED=7`). Full repository run (`logs/run-check.cmd`): 382 tests pass, all type checks and the boundary check clean.

### First run (2026-12-04 09:11 IST), kept as the discovery

Properties 1, 2, 3, 4, 6 and 7 passed. **Property 5 failed** (R5.2, `RestoreTaskPostponement`). Smallest example fast-check found (seed 20261202, shrunk 44 times): a task is created at T, then a billed task at T+1h due at T+2h, postponed at T+1h (new due date T+2h plus one day). At T+3h, restoring the postponement moves the due date back to T+2h, which has passed. Clockspire goes from level 1 (one postponed task) to level 2 (one overdue task and one overdue bill). Gilded Abyss goes from 0 to 1 (one overdue bill). `CompleteTask`, `CancelSubscription` and `VoidLedgerEntry` never raised the level in the runs.

**Owner decision (2026-12-04):** the engine is right and the requirement was wrong. Restore is an undo, not a fix: it returns the task to its original due date, which may honestly be overdue. R5.2 now covers only complete, cancel and void (Property 5a), and the new R5.3 states the real promise of Restore, an exact undo (Property 5b). No application, engine or persistence code changed. Case study: `docs/PROPERTY_TESTING_CASE_STUDY.md`.

8. **Property 8: runway only when every prerequisite holds** (validates R8.1, R8.2). Histories are generated over the five months before April 2027: up to three expenses per month (days 0 to 27, 1 cent to 2,000.00), up to four incomes, up to three subscriptions (some cancelled), and up to four voids applied afterwards. At the viewed time and three other probe times, `runwayEstimate(stateAt(t))` is compared with an oracle written separately from the raw log. The oracle returns a number only if the first ledger entry is at or before the first instant of the earliest of the 3 complete months, each of the 3 months has a non-voided expense, funds are above zero and the burn is above zero. The result must be `estimable: false` exactly when the oracle returns nothing, and must equal the oracle's months when it does. Coverage guard: both outcomes must occur. Lives in `packages/entropy-core/tests/runway.test.ts` with the unit cases.

## Error handling

A failing property prints the fast-check seed, the path and the shrunk counterexample. Each Property 5 failure also names the command, the realm and the levels before and after.
