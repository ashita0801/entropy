# Requirements Document

## Introduction

Correctness properties for ENTROPY (owner request 2026-12-04). Seven statements about the demo seeds, the monthly budget, leak classification, voided entries, the Decay, policy replay and stale world generations, each written so a property-based test (fast-check) can check it through the real engine. Context: `docs/DEMO_GUIDE.md`, `docs/INVARIANTS.md`, `docs/DECISIONS.md` DEC-34 and DEC-35.

Scope: tests and documentation only. No application, engine, contract or persistence code changes under this spec. If a property fails, the smallest failing example is reported to the owner before any code is changed.

## Glossary

- **Anchor:** `demoAnchor(now)`, the load time rounded down to the hour and never earlier than `DEMO_NOW` (DEC-35).
- **Budget total:** `monthlyBudget(state).committedCents`.
- **Active at T:** a subscription with a `SubscriptionAdded` event at or before T and no `SubscriptionCancelled` event at or before T.
- **Voided at T:** an income or expense entry targeted by a `LedgerEntryVoided` event at or before T.
- **Resolving command:** `CompleteTask`, `CancelSubscription` or `VoidLedgerEntry`. `RestoreTaskPostponement` is not one: it is an undo (owner decision 2026-12-04, see R5.3).
- **Undo comparison history:** the same history without the restored `TaskPostponed` event and without its `TaskPostponementRestored` event, with no other event about that task between them.
- **Generation:** one stored history of the local world in `@entropy/persistence`; exactly one is active.

## Requirements

### R1 Demo seeds load at any time

**User story:** As a visitor, I want Load Demo and Load Decay Demo to work on any day, so that the demo always shows the same prepared situations.

1. **R1.1** WHEN the Main Demo or the Decay Demo is seeded for any load time THEN the engine SHALL accept every seed command (26 Main Demo commands, 9 Decay Demo commands).
2. **R1.2** WHEN two seeds use the same anchor THEN the system SHALL produce byte-identical events.
3. **R1.3** The anchor SHALL equal the load time rounded down to the hour, or `DEMO_NOW` if that is later, AND no seeded event SHALL be dated after the anchor.

### R2 Budget total

**User story:** As a visitor in Gilded Abyss, I want the budget figure to be exactly what I recorded this month plus what my subscriptions commit me to.

1. **R2.1** For any history and any time T, the budget total SHALL equal the sum of the `ExpenseAdded` amounts dated from the start of T's UTC calendar month up to T and not voided at T, plus the monthly amounts of the subscriptions active at T.
2. **R2.2** The budget SHALL be marked over IF AND ONLY IF a monthly limit was set at or before T AND the budget total is greater than the latest such limit.

### R3 Leak classification

**User story:** As a visitor, I want a subscription called a leak only when it is small, still running and has gone unreviewed for a month.

1. **R3.1** For any history and any time T, a subscription SHALL be a leak at T IF AND ONLY IF it is active at T, AND its monthly amount is 100,000 cents (1,000.00) or less, AND T is at or after one UTC calendar month after its `SubscriptionAdded` time (day clamped to the last day of the target month).
2. **R3.2** R3.1 SHALL hold at the boundaries: an amount of exactly 1,000.00 can be a leak and 1,000.01 cannot; a subscription is not a leak 1 ms before one calendar month and can be one at exactly one calendar month; a cancelled subscription is never a leak.

### R4 Voided entries

**User story:** As a visitor, I want voiding a mistaken entry to remove its effect while the history still shows it.

1. **R4.1** For any history and any time T, the recorded balance SHALL equal the non-voided income minus the non-voided expenses recorded at or before T.
2. **R4.2** For any history and any time T, the monthly budget's recorded expenses SHALL leave out every expense voided at T.
3. **R4.3** WHEN an entry is voided THEN its original `IncomeAdded` or `ExpenseAdded` event SHALL remain in the history, AND the state SHALL still list the entry, marked voided.

### R5 Decay level

**User story:** As a visitor, I want fixing something never to make the Decay look worse, and I want Restore to undo a postponement exactly, even when the original date has already passed.

1. **R5.1** For any history, any time T and either realm, the Decay level SHALL be an integer from 0 to 4.
2. **R5.2** WHEN a resolving command (complete, cancel, void) is accepted at time T THEN the Decay level of each realm at T SHALL NOT be higher than it was at T before the command.
3. **R5.3** WHEN a postponement is restored at time R THEN, for every time T at or after R, the task's derived state and the Decay of each realm SHALL equal those derived from the undo comparison history at T. This SHALL hold whether the original due date is still ahead at R or has already passed; in the second case the task is overdue in both. Both the `TaskPostponed` and the `TaskPostponementRestored` events SHALL remain in the history.

**Revision (2026-12-04, owner decision):** R5.2 first listed `RestoreTaskPostponement` as a resolving command. Property 5 failed on it (seed 20261202, shrunk 44 times): restoring a billed task whose original due date had passed made it overdue again and raised the Decay (Clockspire 1 to 2, Gilded Abyss 0 to 1). The engine was right and the requirement was wrong: Restore is an undo, not a fix. R5.2 now covers only complete, cancel and void; R5.3 states what Restore really promises. No application code changed. Case study: `docs/PROPERTY_TESTING_CASE_STUDY.md`.

### R6 Policy replay is read-only

**User story:** As a visitor using "What if the rules were different?", I want my history untouched however many replays I run.

1. **R6.1** WHEN `replayUnderPolicy` and `diffReplays` run for any valid policy set at any time THEN the history SHALL be the same array with byte-identical content and the same length.
2. **R6.2** WHEN a command is accepted after any number of replays THEN its `seq` SHALL equal the history length before the replays.

### R7 Stale world generations

**User story:** As a visitor with two tabs open, I want a command from a tab that still shows an old world never to land in any world.

1. **R7.1** WHEN a command envelope names a generation that is not the active one THEN the repository SHALL return `stale-generation` with the active generation's ID.
2. **R7.2** WHEN a command is rejected as stale THEN no generation's stored events SHALL change.
3. **R7.3** WHEN a command is rejected as stale THEN its command ID SHALL NOT be recorded, so the same command sent to the active generation is accepted as new.

### R8 Runway estimate (added 2026-12-04, DEC-38)

**User story:** As a visitor in Gilded Abyss, I want a runway figure only when the app has enough recorded history and funds to stand behind it.

1. **R8.1** For any history and any time T, `runwayEstimate` SHALL return a figure IF AND ONLY IF all of these hold at T: the ledger's first entry is at or before the first instant of the earliest of the 3 complete UTC calendar months before T's month; each of those 3 months holds at least one expense not voided at T; the recorded balance is a finite number above zero; and the monthly burn is a finite number above zero.
2. **R8.2** WHEN a figure is returned THEN it SHALL equal the recorded balance divided by (the non-voided expenses of those 3 months divided by 3, plus the monthly amounts of the subscriptions active at T). The current incomplete month and cancelled subscriptions SHALL NOT be part of it.
