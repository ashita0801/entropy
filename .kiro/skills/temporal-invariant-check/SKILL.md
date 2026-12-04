---
name: temporal-invariant-check
description: Review changes to ENTROPY temporal contracts, event storage, replay, reset lifecycle, and tests for deterministic and append-only behavior.
---

# Temporal Invariant Check

Use this skill for a bounded, read-only review of changes involving `@entropy/contracts`, `@entropy/core`, demo reset behavior, or state reconstruction.

## Review procedure

1. Read the relevant temporal-engine requirements and the changed implementation and tests.
2. Verify that core receives logical time as input and does not read clocks, browser globals, or uncontrolled randomness.
3. Verify that `EventStore` exposes only append/read operations. An append must accept only the next sequence number; no operation may clear or rewrite an existing log.
4. Verify that replay at a historical time is deterministic, uses `(occurredAt, seq)` ordering, and leaves the source log unchanged.
5. Keep world lifecycle outside `EventStore`: starting empty creates a fresh empty store; resetting the demo replaces the store and seeds it with deterministic events.
6. Check tests for rejected commands writing nothing, repeated resets producing the same ordered seed, empty start, and replay/rewind invariants.
6a. Map the change to the canonical invariants in `docs/INVARIANTS.md` (I1 to I7, P-1, P-2). For each invariant the change could affect, name the test that covers it (`packages/entropy-core/tests/invariants.test.ts`, or `packages/entropy-persistence/tests/invariants.test.ts` for I7). If a new command or event type is added, check that the generator in `packages/entropy-core/tests/invariantSteps.ts` produces it; if not, report that as a coverage gap. Verification command: `pnpm test:invariants`.
7. Report concrete findings with severity, file and line, impact, minimal correction, and the focused verification command. Do not edit files or claim a check passed unless it was run.

## Project-specific constraints

- Never put app imports in shared packages; apps consume the shared contracts and core.
- Do not add persistence lifecycle behavior to the in-memory `EventStore`.
- For future IndexedDB persistence, inspect the adapter lifecycle separately: replace the dedicated demo database safely, close existing connections as needed, and ensure both apps observe the resulting state.
- Do not treat open product decisions or unimplemented behavior as approved merely because a test or implementation exists.
