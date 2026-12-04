---
inclusion: fileMatch
fileMatchPattern: ["packages/**", "apps/**", "scripts/check-boundaries.ts"]
---

# Architecture and boundaries

Applies to every change in `packages/` and `apps/`. Details: `.kiro/specs/application-foundation/design.md` s5 and `docs/DECISIONS.md`.

## Structure (never change without the owner)

- Two separate applications: `apps/clockspire/` (tasks, attention, focus) and `apps/gilded-abyss/` (money, expenses, subscriptions). Separate `package.json`, Vite config, entry and tests. Never merge, rename or consolidate them.
- `apps/entropy-host/` only builds and serves their output on one origin. It holds no app source.

## Boundary rules (enforced by `pnpm check:boundaries`)

- B1: no app imports another app.
- B2: no package refers to an app.
- B3: pure packages (`@entropy/contracts`, `@entropy/core`, `@entropy/world`) import no UI or browser code.
- B4: pure packages read no clock and no randomness (`Date.now`, `new Date()`, `Math.random`, `performance.now`). Time is always passed in.
- B5: import packages by name, never by their `src/` path.
- B6: only declared dependencies.

`@entropy/ui` and `@entropy/persistence` may use the browser.

## Contracts and events

- Every action is a Zod command in `@entropy/contracts`; each accepted command appends exactly one event. A new command or event needs owner approval and an entry in `docs/DECISIONS.md`.
- The log is append-only. No operation edits, deletes or reorders an event. Corrections are new events (for example `LedgerEntryVoided`).
- Projections, previews and policy replays are pure reads. They never append.
- Names: commands are imperative (`PostponeTask`), events are past tense (`TaskPostponed`), money is integer cents (`amountCents`), times are epoch milliseconds (`occurredAt`, `dueAt`).
- After any change to contracts or core, run `pnpm test:invariants` (see `docs/INVARIANTS.md`).

## New work

Prefer new files over editing shared ones (see `agent-coordination.md`).
