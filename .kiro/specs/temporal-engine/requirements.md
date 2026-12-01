# Requirements Document

## Introduction

This is the requirements document for the **Temporal Engine, first vertical slice** spec of ENTROPY: the event and command contracts for a task slice and a budget slice, the pure engine in `@entropy/core`, an append-only in-memory event store, and the matching UI in Clockspire and Gilded Abyss (section 1).

**Status:** Kiro proposal, written under D-01 ("have Kiro propose the smallest useful event catalogue", approved 2026-12-01). On 2026-12-01 the owner approved the specific behaviours O-1, O-2, O-6 and O-8 (section 6); the rest of the spec is not yet approved as a whole. Behaviour is limited to what the brief and the approved decisions already require. Anything that would need a new product rule is listed in section 6 as an open decision, not implemented.
**Sources:** `docs/ENTROPY_MASTER_BRIEF.md` (s4, s5, s8, s11, s12), `docs/TEMPORAL_ENGINE_HANDBOOK.md` (s3 to s5, s8 to s11), `docs/OPEN_ITEMS_AND_EOD_PLAN.md` (D-01, D-03, D-04, D-07).

## Glossary

- **Command**: a request from the UI, such as "complete this task"; it may be rejected (handbook s3; E-2).
- **Event**: a fact recorded after a command is accepted; immutable and append-only (handbook s3; E-3).
- **Log**: the ordered list of events; the only source of truth (handbook s3).
- **EventStore**: the persistence boundary holding the log; it exposes only `append()` and `all()` (E-13).
- **State**: data derived from the log at a supplied time `asOf`; never stored as truth (handbook s3; E-5).
- **Start Empty World**: create a fresh, empty store; an existing log is never erased (E-13).
- **Reset Demo World**: create a fresh store and append the deterministic `createDemoSeed()` events (O-9).
- **`DEMO_NOW`**: the fixed logical "now" for the demo seed, independent of the system clock (O-7).
- **Age since added**: `asOf` minus a subscription's `SubscriptionAdded` time; the MVP proxy for review age, not a last-reviewed time (E-14).

## 1. Scope

In scope: the event and command contracts for a task slice and a budget slice, a pure engine in `@entropy/core` (validate, append, replay to a supplied time), an in-memory event store, and mouse/keyboard UI for those commands in Clockspire and Gilded Abyss, with a read-only timeline.

Out of scope for this slice: risk scores, Drifters, focus sessions, budgets and limits, projections and scenarios, explanations, policy comparison, persistence (Dexie), gestures, characters, Observatory as a shared view. Added on 2026-12-01 by owner decision: the deterministic demo seed and reset (O-7, O-9, O-10) and subscription age since added with the D-02 cost, review-age and leak signals (E-14).

## 2. Event catalogue (proposed, D-01)

Every event has `id`, `seq`, `occurredAt` (logical ms), `entityId`, `type`, `schemaVersion` (1), `commandId` and a `payload`. Names follow handbook s4.1. Only `TaskCreated`, `TaskCompleted` and `TaskReleased` were named before; the rest are handbook proposals adopted here.

| Event | Payload | Command | Rejected when |
|---|---|---|---|
| `TaskCreated` | `title`, `importance` (1, 2 or 3), `dueAt?` | `CreateTask` | task ID already exists |
| `TaskPriorityChanged` | `importance` | `ChangeTaskPriority` | task unknown, not active, or importance unchanged |
| `TaskCompleted` | none | `CompleteTask` | task unknown or not active (already completed or released) |
| `TaskReleased` | none | `ReleaseTask` | task unknown or not active |
| `IncomeAdded` | `amountCents`, `label` | `AddIncome` | entry ID already exists |
| `ExpenseAdded` | `amountCents`, `label` | `AddExpense` | entry ID already exists |
| `SubscriptionAdded` | `name`, `amountCents`, `cadence` (`monthly`) | `AddSubscription` | subscription ID already exists |
| `SubscriptionCancelled` | none | `CancelSubscription` | subscription unknown or already cancelled |

## 3. Requirements

| ID | Requirement | Source |
|---|---|---|
| E-1 | Commands and events are defined once, as Zod schemas in `@entropy/contracts`; apps import them and define no copies. | Handbook s2; P-11 |
| E-2 | A command that fails schema validation or a rule in section 2 is rejected with a reason and writes nothing. | Handbook s9 |
| E-3 | An accepted command appends exactly one immutable (frozen) event; the log is append-only. | Brief s5.5 |
| E-4 | A repeated `commandId` produces no second event; the original event is returned. | Handbook s8.7, I8 |
| E-5 | State at time `t` is a pure function of the events with `occurredAt <= t`, folded in `(occurredAt, seq)` order. Time is a parameter; core reads no clock. | Brief s4, s5.1; handbook s5, s8 |
| E-6 | Reconstructing a past state does not change the log. | Brief s5.2; I3 |
| E-7 | A command dated earlier than the latest recorded event is rejected, so accepted events never change an already-reconstructable past. Approved by the owner on 2026-12-01 (O-6). | Brief s5.2, s5.5 |
| E-8 | Task state: each task's status (active, completed, released) and whether an active task is overdue at `t` (`dueAt < t`). | Brief s8.2 |
| E-9 | Budget state: totals of recorded income and expenses, the recorded balance (income minus expenses), active and cancelled subscriptions, and the total of active monthly subscription amounts. Recurring charges are not added as actual expenses (D-03). | Brief s8.3; D-03 |
| E-10 | Each app offers a mouse and keyboard path for its commands and shows rejections. | Brief s6, s11 |
| E-11 | Each app has a timeline slider over recorded event times (D-07). Moving it shows the reconstructed state at that time, read-only; returning to "now" re-enables commands. | Brief s8.4; D-07 |
| E-12 | Amounts are integer cents. | Handbook s8.5 |
| E-13 | `EventStore` offers no way to delete, clear or rewrite events; it only appends the next event (`seq` equal to the log length) and returns the log. **Start Empty World** creates a fresh store and leaves it empty; it never erases an existing log. World lifecycle operations (this one and Reset Demo World, O-9) live outside `EventStore`. This replaces the `clear()` method sketched in handbook s10. | Brief s5.5; owner review 2026-12-01 |
| E-14 | Each subscription in state reports its **age since added** (`asOf` minus the `occurredAt` of its `SubscriptionAdded` event, using only events at or before `asOf`), its `reviewDueAt` (one UTC calendar month after that time, time of day kept, day clamped to the last day of a shorter month) and two separate signals: a **cost signal** (`amountCents <= 100000`) and a **review-age signal** (`asOf >= reviewDueAt`). It is a **leak** only when it is active and both signals hold. Age since added is an MVP proxy for review age (D-02), not a last-reviewed time; cancellation changes the status but not the age and is not a review. Classification never cancels anything. Policy: `SUBSCRIPTION_LEAK_POLICY` v1 in `packages/entropy-core/src/policy.ts`. If the due instant would be later than the largest `Date` (`MAX_TIME_MS`), `reviewDueAt` is `null` and the review-age signal is never due. Gilded Abyss shows each active subscription's cost, age since added, both conditions and the classification with their reasons, using only these core values. | D-02; owner decisions 2026-12-01 |
| E-15 | Every time value (`issuedAt`, `dueAt`, `occurredAt`, `asOf`) is an integer from 0 to `MAX_TIME_MS` = 8640000000000000 inclusive. Contracts reject other values; core rejects an invalid `asOf` or policy input with a `RangeError` rather than producing an Invalid Date. | `Date` range; owner request 2026-12-01 |

## 4. Acceptance criteria

| ID | Check |
|---|---|
| EA-1 | Core tests: valid commands append one frozen event each; invalid or rule-breaking commands are rejected and the log is unchanged; the store exposes only `append` and `all`, earlier snapshots never change, and an out-of-sequence append throws (E-13). |
| EA-2 | Core test: a repeated `commandId` returns `duplicate` and the log length is unchanged. |
| EA-3 | Core tests: determinism (same log and time give equal state), prefix (events after `t` do not change state at `t`), log unchanged by `stateAt`, ordering by `(occurredAt, seq)`. |
| EA-4 | Core tests: task lifecycle and overdue; budget totals and subscription add/cancel; cancelling an unknown subscription is rejected. |
| EA-5 | Clockspire test: creating, re-prioritising, completing and releasing a task through the UI changes the rendered state, and the timeline shows the earlier state read-only. |
| EA-6 | Gilded Abyss test: adding income, an expense and a subscription and cancelling it through the UI changes the rendered totals, and the timeline shows the earlier state read-only. |
| EA-7 | `pnpm check:boundaries` exits 0 with the engine in place. |
| EA-8 | Core test (E-13): a fresh store starts empty, and an existing store's log is unchanged by it. |
| EA-11 | Core tests (E-14): demo ages and signals at `DEMO_NOW`; each demo subscription is a leak at its due instant (not 1 ms before); calendar-month addition incl. year rollover, month-end clamping and February in leap and non-leap years; due instant just before, at and after; inclusive 100000-cent cost boundary; historical `asOf`; age kept and no leak after cancellation; cost independent of age; deterministic replay across independently built stores; log unchanged; Gilded Abyss explanations at `DEMO_NOW` and at a due instant. |
| EA-12 | Contract and core tests (E-15): 0, a normal time and `MAX_TIME_MS` accepted; `MAX_TIME_MS + 1`, fractions, negatives and non-finite values rejected; a due instant exactly at `MAX_TIME_MS` returned, one beyond it `null` and never due. |
| EA-9 | Core tests (O-9): `resetDemo()` called twice yields identical logs (same IDs, order, `seq` and `occurredAt`), equal to `createDemoSeed()`; state at `DEMO_NOW` is identical after each reset; replay and rewind over the seeded log leave it unchanged. |
| EA-10 | **Deferred until persistence is in scope.** After Reset Demo World or Start Empty World against the persisted demo database, Clockspire and Gilded Abyss observe the same resulting log. |

## 5. Non-requirements

The slice has no persistence: reloading a page starts with an empty log. It shows no projections. It does not deduct subscription charges from the balance.

## 6. Open decisions for the owner

| ID | Question | Current handling |
|---|---|---|
| O-1 | Importance scale for tasks. | **Approved 2026-12-01:** 1, 2, 3 shown as Low, Medium, High. |
| O-2 | Currency and display format. | **Approved 2026-12-01:** two decimals, no currency symbol. |
| O-3 | Billing-date rules for monthly subscriptions (which day a charge falls due), needed to deduct derived charges from the balance (handbook s7.2, D-03). | Not implemented; only the monthly commitment total is shown. |
| O-4 | Leak signals and thresholds (D-02 approves separate cost and time-since-review signals; values and a "reviewed" event are not defined). | **Decided 2026-12-01 by the owner; implemented (E-14).** Review age is measured as age since added (MVP proxy; no review event exists). Review-age threshold: one UTC calendar month after `SubscriptionAdded.occurredAt` (28 to 31 days, not a fixed `leakReviewDays`). Cost threshold: 100000 cents per month, inclusive. Leak = active and both signals. No automatic cancellation. |
| O-5 | Task risk formula and policy values (handbook s7.1; D-01 asks for versioned policies). | Not implemented; no tunable value exists yet, so no policy object either. |
| O-6 | Whether backdated commands are allowed (E-7). | **Approved 2026-12-01:** rejected. |
| O-7 | Demo seed contents and fixed demo "now" (handbook s13). | **Approved 2026-12-01.** `DEMO_NOW` = `Date.UTC(2026, 11, 1, 12, 0, 0)` = `1796126400000`, a fixed logical clock, not the system clock. Seed contents: the seven-event seed in O-10. Implemented in `packages/entropy-core/src/demo.ts`. |
| O-8 | Where the due date's time of day falls. | **Approved 2026-12-01:** end of the chosen day in UTC. |
| O-10 | Conflicts between the proposed demo seed (2026-12-01) and the approved contract (section 2, E-3, E-12, E-13). Checked event by event. | **Resolved 2026-12-01 by the owner: a contract-compatible seven-event seed, implemented.** The four unsupported events were dropped; `seq` is zero-based; every event has an explicit time; amounts are integer cents. Events `demo-evt-01` to `demo-evt-07`, `seq` 0 to 6, at `DEMO_NOW` minus: 6 days `IncomeAdded` 320000 "Stipend"; 5 days `TaskCreated` "Submit Systems Architecture Draft" (3, due +1 day); 4 days `TaskCreated` "Pay Cloud Server Invoice" (3, due −1 day); 4 days `SubscriptionAdded` "AetherStream Ultra" 1800 monthly; 3 days `SubscriptionAdded` "Unused Dev Sandbox" 1200 monthly; 1 day `TaskCreated` "Review Semester Notes" (2, due +4 days); 2 hours `ExpenseAdded` 14500 "Takeout and Supplies". No currency symbol (O-2). The original 11-event analysis follows for the record. Compatible with the contract as written: `IncomeAdded` 3200 "Stipend"; `TaskCreated` "Submit Systems Architecture Draft" (importance 3, due `DEMO_NOW` + 1 day); `TaskCreated` "Pay Cloud Server Invoice" (importance 3, due `DEMO_NOW` − 1 day, so overdue at `DEMO_NOW`, E-8); `SubscriptionAdded` "AetherStream Ultra" 18 monthly; `SubscriptionAdded` "Unused Dev Sandbox" 12 monthly; `TaskCreated` "Review Semester Notes" (importance 2, due `DEMO_NOW` + 4 days); `ExpenseAdded` 145 "Takeout and Supplies". **Conflicts:** (1) `BudgetSet`, `TaskPostponed`, `FocusSessionStarted` and `FocusSessionEnded` are not in the contract, and budgets, limits and focus sessions are out of scope (section 1); adding them would extend the approved catalogue. (2) Sequence numbers 1 to 11: the store accepts only `seq` equal to the log length, so a log starts at `seq` 0 (E-3, E-13). (3) `occurredAt` is given only for the focus events; the other events need owner-supplied times at or before `DEMO_NOW`, consistent with `(occurredAt, seq)` order. (4) Amounts are integer cents (E-12): confirm that 3200, 18, 12 and 145 are whole currency units (320000, 1800, 1200 and 14500 cents). **Not representable, so not claimed:** D-02's time-since-review signal (the contract has no review event or field, O-4), so no subscription was classified as a leak at the time (superseded: the owner later approved age since added as a proxy, E-14); runway and budget-limit results (no policy computes them, O-3, O-5). |
| O-9 | How demo reset and empty start behave, including the future persisted-store lifecycle. | **Approved by the owner 2026-12-01; implemented for the in-memory store.** `resetDemo()` / **Reset Demo World** creates a fresh store and appends the deterministic `createDemoSeed()` events (O-10), preserving IDs, event order, sequence numbers and `DEMO_NOW`. **Start Empty World** (E-13) creates a fresh empty store. Both stay outside the append-only `EventStore` interface. When Dexie/IndexedDB persistence is introduced, the adapter must safely replace or recreate the dedicated demo database, close existing connections as necessary, and ensure both apps observe the resulting state (S-7, EA-10, deferred). |
