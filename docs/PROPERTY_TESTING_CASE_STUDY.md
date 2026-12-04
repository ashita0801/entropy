# Property-Based Testing Case Study
## How ENTROPY Found a Hidden Temporal Edge Case

**Project:** ENTROPY — The Myth of the Last Hour
**Area:** Temporal engine, task lifecycle and Decay projection
**Testing approach:** Property-based testing with fast-check, driven by a Kiro spec (`.kiro/specs/correctness/`)
**Status:** Finding identified, requirement corrected (owner decision 2026-12-04, DEC-37), all properties verified passing on 2026-12-04 10:44 IST. Committed to `main` (commit `96ff562`, the tests).

---

## 1. Why this case study matters

ENTROPY uses a deterministic event-driven engine. Its current state is derived from recorded events, and its Decay Mode reflects problems that exist in each world at a particular point in time.

Traditional example-based tests are important, but they may not explore unusual combinations of dates, task states and user actions.

Property-based testing explores many generated histories and can shrink a failure to a small, reproducible example.

During the correctness-property work, this approach exposed a subtle but important interaction between task restoration, overdue deadlines and Decay.

The discovery demonstrated the value of testing domain rules as properties rather than relying only on hand-written examples.

## 2. The property that exposed the issue

The original Property 5 (requirement R5.2) expressed the expectation that resolving a problem should not make Decay worse.

The test tried every "resolving" command the state allowed: task completion, subscription cancellation, ledger-entry voiding and task restoration.

The requirement did not distinguish between:
- An action that resolves a problem.
- An action that reverses an earlier action.
- An action that changes the current state without necessarily improving it.

The generated history exposed that distinction.

## 3. How random testing first missed it

The first version of Property 5 **passed**. It used only the general random histories that the engine's invariant tests already use (1 to 40 valid actions over every command type). Those histories almost never produced a postponement that could be restored after the task's original due time had passed.

A property that never meets its interesting case passes without proving anything. Kiro checked the case directly, saw that it raised the level, and then:
- added a directed generator (a task, billed or not, postponed before or after its due time, then restored later), and
- added coverage guards to Properties 3, 4, 5 and 7, so each fails if it never meets the case it exists to test.

With the directed generator, Property 5 failed after 4 runs.

## 4. The minimal failing example

fast-check shrank the failure:

- Seed: `20261202`
- Shrinks: `44`
- Property: Property 5 (R5.2), command `RestoreTaskPostponement`

The reduced scenario:

1. A billed task is created at T+1 hour.
2. Its original due date is T+2 hours.
3. It is postponed at T+1 hour (new due date T+2 hours plus one day).
4. At T+3 hours, the user restores the postponement.
5. Restore returns the task to its original due date, which is now in the past.
6. The task becomes overdue.
7. Its bill also becomes overdue.

The derived Decay changes:
- Clockspire: level 1 (one postponed task) → level 2 (one overdue task, one overdue bill).
- Gilded Abyss: level 0 → level 1 (one overdue bill).

`CompleteTask`, `CancelSubscription` and `VoidLedgerEntry` never raised the level in any run.

## 5. What the test taught us

Restore is not equivalent to Complete.

Restore is an undo. Its purpose is to reverse the postponement and return the task to its original due date.

If that original due date has passed, the restored task should be overdue. Suppressing that would conceal a real consequence of time.

This is consistent with ENTROPY's domain principle:

**Time is not hidden, and restoring an earlier decision does not erase what happened while time was passing.**

The failure therefore exposed an incorrect assumption in the requirement, not a malfunction in the temporal engine or the Decay rules.

## 6. Corrected property model

The corrected specification separates genuine resolution from restoration.

### Property 5a — Genuine resolution does not increase Decay (R5.1, R5.2)

Applies to:
- Completing a task.
- Cancelling an active subscription.
- Voiding a recorded ledger entry.

For generated histories, each such command is tried on a copy of the engine; if accepted, neither realm's Decay level may be higher afterwards. The level is always an integer from 0 to 4. Restore is intentionally excluded.

### Property 5b — Restore is an exact undo (R5.3)

When a postponement is restored, the task's derived state must match the state that would have existed if that postponement had never occurred.

How the test checks it:
- Two engines get the same random history and the same new task (billed or not).
- The first gets one to three postponements, then a restore of the latest. The second gets the same postponements except the latest, and no restore. No other event touches that task.
- At the restore time, 1 ms later, 1 ms either side of the restored due date, and later times, the task's full derived view (due date, overdue, schedule changes, postponement count, what can be restored, status, bill) and the Decay of both realms must be equal in the two engines.
- A coverage guard requires runs where the original due date was still ahead at the restore and runs where it had already passed. In the second case the restored task is overdue in both engines, as it should be.

Exact undo refers to the derived state, not deletion of history: the test also checks that both the `TaskPostponed` and the `TaskPostponementRestored` events remain in the history.

This is stronger than "Restore must not increase Decay". It tests what Restore actually promises, including the passed-date case that first failed.

## 7. What did not change

The correction was to the property specification and its tests only. Unchanged:
- The event engine and event ordering.
- Task restoration semantics.
- Decay calculation rules.
- Policy evaluation.
- Persistence and the command retry behaviour.
- Task and financial business rules.

Any change outside this scope would need a separate demonstrated defect and explicit review.

## 8. Verification record

### Discovery run (2026-12-04 09:11 to 09:12 IST)

`logs/run-check.cmd`, the local stand-in for `pnpm check` (type checks for 7 projects and `scripts/`, boundary check, every Vitest suite, host tests):

| Area | Result |
|---|---:|
| Contracts | 44 passed |
| Core | 144 passed, 1 failed (Property 5) |
| World | 35 passed |
| Persistence | 24 passed |
| Clockspire | 77 passed |
| Gilded Abyss | 42 passed |
| Scripts | 11 passed |
| Host | 3 passed |
| **Total** | **380 passed, 1 failed** |

All type checks and the boundary check passed.

### After the correction (2026-12-04)

1. **10:42 IST:** the correctness file alone, `node node_modules/vitest/vitest.mjs run tests/correctness.test.ts` in `packages/entropy-core` (seed 20261202, 100 runs): 7 of 7 pass (Properties 1, 2, 3, 4, 5a, 5b, 6).
2. **10:44 IST:** Properties 5a and 5b with more runs and another seed (`INVARIANT_RUNS=1000`, `INVARIANT_SEED=7`, `-t "Property 5"`): 2 of 2 pass. Run because 5b passed on its first attempt.
3. **10:44 to 10:46 IST:** full `logs/run-check.cmd`:

| Area | Result |
|---|---:|
| Contracts | 44 passed |
| Core | 146 passed |
| World | 35 passed |
| Persistence | 24 passed (includes Property 7, 20 runs) |
| Clockspire | 77 passed |
| Gilded Abyss | 42 passed |
| Scripts | 11 passed |
| Host | 3 passed |
| **Total** | **382 passed, 0 failed** |

All type checks and the boundary check passed. No application code changed, so the browser e2e, packaging and builds were not rerun for this step.

**Commit:** the tests are in commit `96ff562` on `main`.

## 9. Engineering lesson

Property-based testing is not just a way to generate more test cases. It challenges assumptions in the domain model.

Here, a generated temporal history showed that "fixing a problem" was too broad to include an undo. The right response was to clarify the requirement and strengthen the test, not to change correct application behaviour to satisfy an inaccurate assertion.

**The test found a requirement defect before it became an application change.**

That is why property-based testing belongs in the ENTROPY engineering process.

---

Sources: `.kiro/specs/correctness/` (requirements R5.1 to R5.3, design, tasks), `packages/entropy-core/tests/correctness.test.ts`, and the owner's local working files `docs/DECISIONS.md` (DEC-36, DEC-37), `docs/TEST_PLAN.md` and `logs/check-summary.txt` (10:44 run). Those three are kept on the owner's computer and not published, because they hold system and owner details.
