# ENTROPY: Temporal Engine Handbook

**Working date:** 30 November 2026  
**Status:** Engineering proposal for review and conversion into Kiro specifications  
**Packages:** `packages/entropy-core`, `packages/entropy-contracts`

**Project owner:** Ashita Phulwani

This handbook records my current technical direction for the temporal engine. The event names, formulas, parameter values and API examples below are proposals for Kiro to evaluate and turn into a specification; they are not settled contracts or claims about implemented behavior.

## 1. The idea in one formula

**Immutable Events + Versioned Policies + Timestamp = Reconstructed State**

\[
S(t) = f(E_{\leq t}, P_v, t)
\]

The state at time `t` is a pure function of the events up to `t`, the policy version in force, and `t` itself. History is never edited. The past is rebuilt by replay; the future is simulated, never fabricated.

## 2. Package rules

| Package | Contains | Must not contain |
|---|---|---|
| `entropy-contracts` | Event types, command types, policy schemas, shared IDs | Logic, React, browser APIs |
| `entropy-core` | Replay, reducers, projection, explanation, adapters | React, browser APIs, IndexedDB, UI imports, `Date.now()`, `Math.random()` |
| `apps/*` | UI, persistence (Dexie), gesture and mouse controllers | Direct state mutation; duplicate copies of event types |

Apps depend on the engine. The engine never depends on an app.

## 3. Core concepts

| Concept | Meaning |
|---|---|
| Command | A request from the UI or a gesture, such as "complete this task". It may be rejected. |
| Event | A fact that happened, recorded after a command is accepted. Immutable and append-only. |
| Log | The ordered list of events. The only source of truth. |
| Policy | Versioned rules that turn events into meaning (risk, burn rate, leak thresholds). |
| State | Derived data at a timestamp. Never stored as truth; always rebuildable. |
| Scenario | A set of hypothetical events layered on the log for a simulation. Never written to the log. |
| Adapter | A domain module (tasks, budget) that supplies its own reducer and derived metrics. |

## 4. Event model (proposed)

```ts
interface BaseEvent {
  id: string;            // unique; deterministic in the demo seed
  seq: number;           // position in the log, assigned on append
  occurredAt: number;    // logical time in milliseconds
  entityId: string;      // task, subscription, session, choice...
  type: string;
  schemaVersion: number;
  commandId?: string;    // for idempotency
}
```

**Ordering rule:** events sort by `(occurredAt, seq)`. Two events at the same time are still ordered, so replay is unambiguous.

### 4.1 Proposed event catalogue

| Event | Domain | Main payload | Effect on state |
|---|---|---|---|
| `TaskCreated` | Tasks | `title`, `importance`, `dueAt?`, `estimateMin?` | Adds an active task |
| `TaskPriorityChanged` | Tasks | `newImportance` | Changes priority and risk |
| `TaskPostponed` | Tasks | `newDueAt` | Raises postpone count, shifts due date |
| `TaskCompleted` | Tasks | none | Removes from active workload |
| `TaskReleased` | Tasks | `reason?` | Removes from active workload; retained in history |
| `TaskRestored` | Tasks | none | Returns a released task to active |
| `FocusSessionStarted` | Focus | `sessionId`, `taskId` | Marks the task protected |
| `FocusSessionEnded` | Focus | `durationMin` | Adds focus minutes |
| `IncomeAdded` | Budget | `amount`, `label` | Raises balance |
| `ExpenseAdded` | Budget | `amount`, `label` | Lowers balance |
| `BudgetSet` | Budget | `monthlyLimit` | Sets the limit |
| `SubscriptionAdded` | Budget | `name`, `amount`, `cadence` | Adds a recurring charge |
| `SubscriptionCancelled` | Budget | none | Stops future charges |
| `ChoiceProtected` | Story | `targetId` | Records the protected item |
| `ChoiceReleased` | Story | `targetId` | Records the released item |
| `PolicyChanged` | Policy | `policyId`, `version`, `effectiveFrom` | Switches rules from that time onward |

For now, I am treating `TaskCreated`, `TaskCompleted` and `TaskReleased` as the only previously named events. The remaining event names are proposals.

## 5. Replay and reconstruction

**About the code samples in this handbook.** They are design sketches, not compiled code. `BaseEvent` (section 4) and `Policy` (section 6) are valid standalone TypeScript and are proposed shapes. The blocks in sections 5 and 5.1 to 5.3 are labelled pseudocode: their types and helper functions are placeholders. The `DomainAdapter` (section 7) and `TurningEngine` (section 12) interfaces are TypeScript sketches that mention types (`Event`, `State`, `Derived`, `Command`, `Result`, `PolicyRef` and others) that the `temporal-engine` specification will define; they will not compile until then.

Pseudocode (not compilable: `Event`, `PolicySet`, `State`, `initialState`, `sortedEvents`, `reduce`, `derive` and `policyInForce` are placeholders):

```text
function stateAt(log: Event[], asOf: number, policies: PolicySet): State {
  let state = initialState();
  for (const e of sortedEvents(log)) {
    if (e.occurredAt > asOf) break;
    state = reduce(state, e, policyInForce(policies, e.occurredAt));
  }
  return derive(state, asOf, policyInForce(policies, asOf));
}
```

Two steps:
1. `reduce` folds events into base state.
2. `derive` computes time-dependent values (overdue risk, runway) at `asOf`.

Both are pure. Neither reads a clock.

**Where "now" comes from:** the app passes `asOf` in. The scrubber changes `asOf`. In the demo, "Now" is a fixed demo time, so the same video can be recorded repeatedly.

### 5.1 Projection

Pseudocode signature (parameter types and a required parameter after an optional one are not valid TypeScript as written):

```text
function project(log, asOf, scenario?: ScenarioEvent[], policies): State
```

Projection replays the real log up to the present, then applies derived rules and any scenario events forward to `asOf`. It returns a result flagged `isProjection: true`. It never appends to the log.

### 5.2 Explanation

Pseudocode signature (parameters are untyped here):

```text
function explain(
  entityId,
  metric,
  asOf
): { value: number; contributors: Event[]; policy: PolicyRef }
```

Returns the events and policy version that produced a value. This powers "select an event to see why the state changed".

### 5.3 Policy comparison

Pseudocode signature (parameters are untyped here):

```text
function compare(
  log,
  asOf,
  policyA,
  policyB
): { a: State; b: State; diff: Delta[] }
```

Runs the same log under two policy versions without changing history. This powers "change a policy and compare futures".

## 6. Policies

A policy is plain data with a version number, not code scattered through the UI.

```ts
interface Policy {
  id: string;
  version: number;
  tasks: {
    riskLeadDays: number;
    postponePenalty: number;
    minutesPerTaskDefault: number;
  };
  budget: {
    burnWindowDays: number;
    leakMaxMonthlyCostCents: number;       // approved: 100000 (inclusive), D-02
    leakReviewAfterCalendarMonths: number; // approved: 1 UTC calendar month after SubscriptionAdded, D-02
  };
}
```

### Interpretation modes

- **As recorded:** each moment is evaluated with the policy version in force at that moment (`PolicyChanged` events decide this).
- **Counterfactual:** the whole log is evaluated under a chosen policy, for comparison only. It does not rewrite anything.

A policy change is itself an event, so it is visible in history and never edited afterwards.

## 7. Domain adapters

TypeScript sketch (`Event` and `Derived` are not yet defined; the `temporal-engine` specification will define them):

```ts
interface DomainAdapter<S> {
  id: string;
  initial(): S;
  reduce(state: S, event: Event, policy: Policy): S;
  derive(state: S, asOf: number, policy: Policy): Derived;
}
```

The engine runs every registered adapter over the same log. An adapter ignores events it does not know. This is how one engine serves Clockspire and Gilded Abyss, and how a third domain could be added.

### 7.1 Tasks adapter (proposed maths)

- **Active workload:** sum of `estimateMin` (or the default) over active tasks.
- **Overdue risk:** with `d` days until due, `risk = clamp(1 - d / riskLeadDays, 0, 1)`, plus `postponeCount * postponePenalty`, then clamped to 0–1. A task with no due date uses only the postpone term.
- **Drifter count:** number of active tasks whose risk is above a threshold or that are overdue.
- **Protected:** a task with an open focus session.

### 7.2 Budget adapter (proposed maths)

- **Balance at `t`:** opening balance, plus income, minus expenses, minus recurring charges that fall due up to `t`.
- **Recurring charges:** derived from each `SubscriptionAdded` by its cadence until a `SubscriptionCancelled`. They are computed, not stored as extra events.
- **Burn rate:** average daily net spending over `burnWindowDays` before `t`.
- **Runway (days):** balance / burn rate when burn rate is positive; otherwise unlimited.
- **Leak (owner decision D-02, 2026-12-01; implemented as `SUBSCRIPTION_LEAK_POLICY` v1 in `packages/entropy-core/src/policy.ts`):** two separate signals, each evaluated at `t`:
  - *Cost signal:* the monthly amount is at or below `leakMaxMonthlyCostCents` (100,000 cents).
  - *Review-age signal:* `t` is at or after one UTC calendar month after the subscription's original `SubscriptionAdded` time, with the time of day kept and the day clamped to the last day of a shorter month. This "age since added" is an MVP proxy: there is no review event, so it does not measure when the subscription was last reviewed. The interval is 28 to 31 days, not a fixed number of days. Cancellation does not reset it.
  - A subscription is a leak only when it is active and both signals hold. The label never cancels anything.

These formulas and parameters are proposals, not validated financial advice or final product rules. The implementation must explain projections and avoid presenting estimates as guaranteed outcomes.

### 7.3 Story adapter

Turns state into narrative signals (Drifter count, Morvex intensity, whether the Null has weakened) so the world follows real state, as the master brief requires (`docs/ENTROPY_MASTER_BRIEF.md`, sections 2, 7 and 11) and as the narrative-state contract in `docs/STORY_BIBLE.md` (section 7) describes. Character and story details beyond what the signals need are outside this handbook; the Story Bible marks its own open decisions.

## 8. Determinism rules

1. No `Date.now()` or `new Date()` inside the engine. Time is always a parameter.
2. No `Math.random()`. The demo seed uses a seeded generator and fixed IDs.
3. Reducers are pure: same input, same output, no mutation of inputs.
4. Sort before you fold: always `(occurredAt, seq)`.
5. Floating-point values are rounded consistently at the boundary (for example, to cents).
6. State comparison uses a stable serialisation, so tests can compare a hash.
7. Commands carry an ID; a repeated command ID produces no second event.

## 9. Commands to events

`UI or gesture → Command → validate against current state → Event appended`

Validation examples:
- Completing a task that is already completed is rejected.
- Cancelling an unknown subscription is rejected.
- A rejected command writes nothing.

Gestures and the mouse use the same commands, so both paths give identical events.

## 10. Persistence

The engine talks to an `EventStore` interface only.

| Method | Purpose |
|---|---|
| `append(event)` | Add one event and return its sequence |
| `all()` | Return the log in order |
| `clear()` | For the demo reset only |

Implementations: an in-memory store for tests and a Dexie (IndexedDB) store for the apps. Snapshots are optional and only worth adding if replay becomes slow; demo logs are expected to be small.

## 11. Invariants and tests

These are the invariants I want the first engine tests to cover. Kiro should check that each property fits the approved engine design before implementing it. Property-based testing with `fast-check` is one option. Its compatibility with the declared Vitest was confirmed in a Task 1 probe in a temporary project (D-05, Q-12); no repository tests exist yet.

| ID | Property | How to test |
|---|---|---|
| I1 | **Determinism:** same log, policy and `asOf` give same state | Compute twice; compare hashes |
| I2 | **Prefix:** state at `t` depends only on events at or before `t` | Add events after `t`; state at `t` is unchanged |
| I3 | **Append-only:** replay and rewind never change the log | Hash log before and after |
| I4 | **Projection purity:** projecting never appends events | Compare log length and hash |
| I5 | **Round trip:** rewind to `t1` then forward to `t2` equals computing `t2` directly | Compare states |
| I6 | **Policy immutability:** a `PolicyChanged` event does not alter state before `effectiveFrom` | Compare earlier states |
| I7 | **Independent events commute:** events on different entities at the same time give the same state in either order | Shuffle and compare |
| I8 | **Idempotent commands:** same command ID twice gives one event | Submit twice |
| I9 | **Cross-app consistency:** both adapters read shared events the same way | Run both over one log |

Also write example-based tests for each adapter's formulas, and a fixture-driven test of the full demo seed.

## 12. Public API (proposed)

TypeScript sketch (`Command`, `Result`, `Event`, `State`, `PolicyRef`, `ScenarioEvent`, `Comparison` and `Explanation` are not yet defined):

```ts
interface TurningEngine {
  submit(command: Command): Result<Event>;
  stateAt(asOf: number, opts?: { policy?: PolicyRef }): State;
  project(asOf: number, scenario?: ScenarioEvent[]): State;
  compare(asOf: number, a: PolicyRef, b: PolicyRef): Comparison;
  explain(entityId: string, metric: string, asOf: number): Explanation;
  history(range?: { from: number; to: number }): Event[];
}
```

The shared scrubber calls `stateAt` for the past and present and `project` for the future.

## 13. Demo seed

A deterministic seed creates a realistic log with a seeded generator: tasks of different ages and priorities, a few postponed more than once, some focus sessions, a budget with income and expenses, and several subscriptions including a few small leaks. Fixed IDs and fixed "now" keep recordings repeatable. Reset clears the store and reloads the seed.

## 14. Candidate decision records

These are proposed decisions, not approved ADRs. I will mark them approved only after reviewing the foundation and engine specifications.

| ADR | Decision | Reason |
|---|---|---|
| ADR-1 | Event sourcing is the single source of truth | Gives free rewind, replay and explanation |
| ADR-2 | `entropy-core` is pure TypeScript | Easy to test and reuse; no UI coupling |
| ADR-3 | Time is injected, never read | Determinism and repeatable demos |
| ADR-4 | Simulations live outside the log | Keeps history honest |
| ADR-5 | Policies are versioned data and changes are events | History stays explainable |
| ADR-6 | Gestures send commands, never mutate state | One path to state, identical for mouse and camera |
| ADR-7 | Derived values are computed, not stored | No drift between stored and true values |

Add a decision record when an owner decision is made. Until then, treat the entries above as proposed design direction, not approved behavior.
