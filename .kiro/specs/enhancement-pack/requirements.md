# Requirements Document

## Introduction

The ENTROPY enhancement pack (owner prompt `docs/KIRO_PROMPT_ENHANCEMENT_PACK.md`, approved 2026-12-02 23:07 IST with owner answers Q1 to Q7). It adds seven features to the existing two applications without changing their structure, the event contracts or the compliance rules in the owner's Final Overriding Directive. Every new feature lives in new files where possible, so it can be removed by deleting those files. Nothing is committed until the owner asks.

## Glossary

- **Recorded state:** state rebuilt by `stateAt` from real events.
- **Scenario:** a hypothetical input (a policy value, a future time). Never an event.
- **View intent:** a request to change what is shown (for example the viewed time). Never a domain command.

## Requirements

### EP-1 Invariants (F1)

1. The engine SHALL have one named property test for each invariant I1 to I7 in `docs/INVARIANTS.md`, run through the real command path (`createEngine` and `submit`).
2. WHEN `pnpm test:invariants` runs THEN it SHALL print the seven invariant names and pass.
3. The former "prefix" property SHALL be kept, named P-1. No existing test SHALL be removed or weakened.
4. I6 SHALL mean: commands on different entities at the same time give the same state in either storage order (owner-approved Q2).

### EP-2 Policy replay (F2)

1. WHEN a visitor changes a replayable policy value and runs a replay THEN the system SHALL show each derived value that changes, before and after, with the recorded events that caused it.
2. Scenario policies SHALL be inputs only; no `PolicyChanged` event (Q3). The recorded policies (`SUBSCRIPTION_LEAK_POLICY`, `PRICE_IN_TIME_POLICY`, `POSTPONE_POLICY`) SHALL NOT change.
3. Replay SHALL leave the event log byte-identical (tested).
4. Replay SHALL apply only to derived values; recorded decisions (for example a stored postponed due date) SHALL be shown as unchanged.

### EP-3 The Decay and the ghost panel (F3)

1. The system SHALL derive a decay level 0 to 4 from real state at the viewed time: overdue tasks, effective postponements, bills past due (Clockspire); leaking subscriptions, projected late fees, monthly budget overrun (Gilded Abyss).
2. Each app SHALL render the level as a visual layer, with a caption naming the causes, labelled "projected, not recorded" when the viewed time is in the future.
3. A ghost panel SHALL list what changes between now and the viewed time, labelled as not recorded.
4. Neither SHALL append events or change recorded state (tested). `Observatory.tsx` SHALL NOT change.
5. WHEN `prefers-reduced-motion` is set THEN the layer SHALL be static. Nothing SHALL flash.

### EP-4 Swipe scrubs time (F4)

1. WHEN the camera is on and an open palm swipes sideways THEN Clockspire SHALL move the viewed time back or forward by one step, clamped to the Observatory range (Q7).
2. The swipe SHALL produce a view intent through the same handler as the slider, never a command.
3. A pinch, slow drift, vertical motion or tracking loss SHALL NOT trigger a swipe. One physical swipe SHALL give one step.
4. Thresholds SHALL be labelled "proposed, unmeasured" until the owner's device trial (`docs/DEVICE_TRIAL.md`).

### EP-5 The Lightless Hour (F5)

1. An opt-in control SHALL enter a dark mode where the pointer becomes a candle lighting a small area (Q6).
2. The light SHALL reveal details grounded in real state (Drifters in Clockspire, leaking subscriptions in Gilded Abyss).
3. At least three decoy exits SHALL NOT exit. Holding the flame still for about two seconds SHALL exit.
4. Safety nets: `Tab` always reaches a hidden "Return to light" button; hints escalate at 60 s and 180 s; reduced motion shows the exit immediately; a reload always returns to light; touch is supported.
5. Entering, exploring and leaving SHALL append no event (tested). No flashing above three per second.

### EP-6 Kiro workshop (F6)

1. New steering files, hooks, skills, a `tick` agent and a `ticks-workshop` Power SHALL each be used at least once and logged in `docs/KIRO_USAGE.md`.
2. Nothing under `.kiro/` SHALL be imported by the shipped apps.

### EP-7 Submission writing (F7)

1. Blog and social drafts SHALL use only recorded evidence, with `[MEASURE: ...]` placeholders for unmeasured numbers.
2. Prize categories SHALL be claimed only where their conditions are verified.

### EP-8 Compliance (all batches)

1. The two app folders, their independent builds and the integrated host SHALL keep passing `packaging.check.mjs`, the shared-world e2e and `pnpm check`.
2. Boundary rules B1 to B6 SHALL keep passing. No new runtime dependency without a stated reason.
