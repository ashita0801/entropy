# Implementation Plan

Tests and documentation only. Never commit, stage or unstage (owner commits). Shared-file edits are logged in `.kiro/steering/agent-coordination.md` first.

- [x] 1. Write `requirements.md` (R1 to R7, EARS style) and `design.md` (generators, oracles, numbered correctness properties tied to requirement IDs).
- [x] 2. Properties 1 to 6 in the new file `packages/entropy-core/tests/correctness.test.ts`, each named "Property N (validates R…)", using `stepsArb` and `build` from `invariantSteps.ts` (unchanged) and independent oracles.
  - [x] 2.1 Property 1, demo seeds at any load time (R1.1 to R1.3). Passes.
  - [x] 2.2 Property 2, budget total (R2.1, R2.2). Passes.
  - [x] 2.3 Property 3, leak classification with boundary subscriptions (R3.1, R3.2). Passes, with a coverage guard.
  - [x] 2.4 Property 4, voided entries (R4.1 to R4.3). Passes, with a coverage guard.
  - [x] 2.5 Property 5, Decay level (R5.1, R5.2), with a directed restoration fragment and a coverage guard. First run **failed** (R5.2, `RestoreTaskPostponement`); smallest example in `design.md`, "First run". After the owner decision: Property 5a (complete, cancel, void) passes.
  - [x] 2.5b Property 5b, Restore is an exact undo (R5.3), comparing against a second engine without the restored postponement, with a coverage guard for original due dates ahead and passed. Passes (also 1,000 runs, seed 7).
  - [x] 2.6 Property 6, policy replay is read-only (R6.1, R6.2). Passes.
- [x] 3. Property 7 in the new file `packages/entropy-persistence/tests/correctness.test.ts`: two repository connections, world switches, stale submits (R7.1 to R7.3). Passes, with a coverage guard.
- [x] 4. Report the Property 5 counterexample to the owner before changing any code. No application, engine or persistence code was changed.
- [x] 5. Owner decision on Property 5 (2026-12-04): correct the requirement, not the application. R5.2 narrowed to complete, cancel and void; R5.3 and Property 5b added (exact undo). Spec, test and DEC-36 updated; case study in `docs/PROPERTY_TESTING_CASE_STUDY.md`.
- [x] 6. Rerun everything after the correction (2026-12-04 10:44 IST): 382 tests pass, type checks and boundary check clean.
- [x] 7. Run every test in the repository; record the counts in `docs/TEST_PLAN.md`, `docs/KIRO_USAGE.md` and DEC-36 (`write-adr` skill).
