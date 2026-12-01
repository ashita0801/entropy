# Temporal Engine, first vertical slice: Tasks

Requirement IDs refer to `requirements.md`. The engine API is: `createEngine(store)` with `submit(command)`, `history()` and `stateAt(asOf)`; `createInMemoryEventStore()` (exposes only `append` and `all`); and the pure functions `decide(log, command)` and `stateAt(log, asOf)`. Results are in `docs/KIRO_USAGE.md` ("First vertical slices results").

- [x] **S-1. Contracts.** Zod command and event schemas in `@entropy/contracts` (E-1, E-12). Verify: contracts tests. At this milestone: 6 new tests, passed. Current (2026-12-01): 18 in `@entropy/contracts` (schemas 17, index 1), passed.
- [x] **S-2. Engine.** `decide`, `stateAt`, `createEngine`, in-memory store in `@entropy/core` (E-2 to E-9, E-13). Verify: EA-1 to EA-4 and EA-8 (core tests, passed). Current (2026-12-01): 61 in `@entropy/core` (engine 15, demo 16, policy 25, decide 4, index 1), passed.
- [x] **S-3. Clockspire task slice.** Task form, actions, lists, chronicle and timeline (E-10, E-11). Verify: EA-5. At this milestone: 4 tests in `TaskSlice.test.tsx`, passed. Current (2026-12-01): 5 in `@entropy/clockspire` (TaskSlice 4, App 1), passed.
- [x] **S-4. Gilded Abyss budget slice.** Income/expense form, subscriptions, totals, chronicle and timeline (E-10, E-11). Verify: EA-6. At this milestone: 13 tests in `BudgetSlice.test.tsx`, passed. Current (2026-12-01): 22 in `@entropy/gilded-abyss` (BudgetSlice 21, App 1), passed.
- [x] **S-5. Checks.** Root typecheck, tests, builds and boundary check (EA-7, passed).
- [x] **S-6. Reset Demo World (O-9, O-10).** `createDemoSeed()` and `resetDemo()` in `packages/entropy-core/src/demo.ts`, outside `EventStore`; seven-event seed. Verify: EA-9 (`tests/demo.test.ts`, passed).
- [x] **S-8. Subscription signals (E-14, D-02, O-4).** `SubscriptionView` gains `ageSinceAddedMs`, `reviewDueAt`, `costSignal`, `reviewAgeSignal` and `isLeak`, using `SUBSCRIPTION_LEAK_POLICY` v1 (100000 cents per month inclusive; one UTC calendar month). Verify: EA-11 (`tests/demo.test.ts`, `tests/policy.test.ts`, passed).
- [x] **S-9. D-02 explanations in Gilded Abyss and time range (E-14, E-15).** Per-subscription cost, age and classification explanations from core values; `TimeSchema` capped at `MAX_TIME_MS`; explicit handling of unrepresentable due instants. Verify: EA-11, EA-12 (passed).
- [x] **S-10. Decide at the command time (E-2, E-7).** `decide()` reads state through `stateForDecision()` at `command.issuedAt` instead of `MAX_TIME_MS`, so time-dependent values (overdue, age, review-age and leak signals) are evaluated at the decision time. Verify: `tests/decide.test.ts` (4 tests, passed).
- [ ] **S-7. Persisted lifecycle (O-9).** **Deferred until persistence (Dexie/IndexedDB) is in scope.** Replace or recreate the dedicated demo database safely, close open connections if needed, and verify both apps observe the result (EA-10).

Not verified by Kiro in a browser: the UI tests run under happy-dom. The owner reported using both apps in a browser on 2026-12-01.
