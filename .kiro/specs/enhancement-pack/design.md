# Design

## Principle

New features are new files. Existing files get at most an export line, an import, or one mounting line per feature, recorded in `.kiro/steering/agent-coordination.md` when the file is shared with Kiro Crew.

## F1 Invariants

`packages/entropy-core/tests/invariants.test.ts`. A fast-check arbitrary generates valid command sequences (tasks, scheduling, ledger, subscriptions) at increasing times; each is submitted to a real in-memory engine, so properties exercise `decide` and the store. Fixed seed (`INVARIANT_SEED`, default 20261202), runs from `INVARIANT_RUNS` (default 100).

## F2 Policy replay

`packages/entropy-core/src/policyReplay.ts`, pure. It recomputes only policy-dependent derived values from recorded state, using a `PolicySet`:

| Policy field | Derived values it can change |
|---|---|
| `leak.maxMonthlyCostCents` | Each subscription's cost condition and leak classification |
| `leak.reviewAfterCalendarMonths` | Review-due time, review-age condition and leak classification |
| `priceInTime.hourlyValueCents` | Work-hours of every subscription, bill and late fee |
| `priceInTime.lateFeeCents` | Projected late fee per overdue bill, projected outflow |

`POSTPONE_POLICY` is not replayable: a postponement's new due date is recorded in its event. The engine's own constants and functions are untouched. UI: `packages/entropy-ui/src/PolicyReplayPanel.tsx`.

## F3 The Decay

`packages/entropy-core/src/decay.ts`: `decayAt(state, projection?)` returns signals and a level (`DECAY_POLICY` v1: 0 signals → 0, 1 → 1, 2 to 3 → 2, 4 to 5 → 3, 6 or more → 4; a presentation rule, labelled). `ghostDiff(log, now, viewAt)` lists changes between two times. UI: `DecayLayer.tsx` with `decay.css` (its own stylesheet), `GhostPanel.tsx`.

## F4 Swipe

`apps/clockspire/src/gesture/swipe.ts`, pure tracker over palm samples. `HandOfTime.tsx` gains an optional `onScrub` prop and feeds the tracker; Clockspire's `App.tsx` passes its existing view-change handler.

## F5 The Lightless Hour

`packages/entropy-ui/src/lightless.ts` (pure exit, decoy and hint logic), `LightlessHour.tsx`, `lightless.css`. The candle position is set with CSS custom properties in an animation frame, not React state. Each app passes its real reveals as props.

## F6 and F7

Files under `.kiro/` and `docs/submission/`. Hook scripts in `scripts/`, using `node` (pnpm is not on Kiro's PATH).
