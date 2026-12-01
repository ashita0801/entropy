# ENTROPY — Open Decisions and Next Steps

**Project owner:** Ashita Phulwani  
**Updated:** 1 December 2026

This is my working decision register for the Kiroween build. The recommendations below describe my current preferences; they are not approvals unless I mark them approved. Implementation and test results belong in the evidence log only after they have happened.

## Decisions for review

| ID | Topic | My current preference | Status |
|---|---|---|---|
| D-01 | Event names, types and policy values | Have Kiro propose the smallest useful event catalogue. Keep tunable values in versioned policies and use separate rules for tasks and money. | Approved by owner, 2026-12-01 |
| D-02 | Subscription leak signals | Use cost and time-since-review as separate signals, with an explanation for each. Age alone should not label a subscription harmful or cancel it. | Approved by owner, 2026-12-01. MVP rules approved the same day: review age is measured as "age since added" (time since the original `SubscriptionAdded`), not a real last-reviewed time. Review-age signal: due one UTC calendar month after that time (28 to 31 days, not a fixed day count). Cost signal: at most 100,000 cents per month. A subscription is a leak only when it is active and both signals hold; the signals stay separate, and nothing is cancelled automatically. |
| D-03 | Recurring charges | Record subscription creation, changes and cancellation. Derive expected future charges; do not add projected charges as actual expenses. | Approved by owner, 2026-12-01 |
| D-04 | Replay snapshots | Skip snapshots for the MVP. Revisit only if profiling shows replay is too slow. | Approved by owner, 2026-12-01 |
| D-05 | Property testing | Use Vitest with fast-check if Kiro confirms package compatibility during setup. | Resolved: owner delegated the decision to the Task 1 result (Q-12). In a temporary project, fast-check 4.11.0 ran with Vitest 5.1.2 (3 tests passed). Since 2026-12-01, `@entropy/core` has 2 fast-check property tests (passing). |
| D-06 | Opening voice | Nyxara opens as the guide; Aevaryn remains the Keeper and appears later. | Approved by owner, 2026-12-01 |
| D-07 | Observatory control | Build a usable timeline slider first. Treat the astrolabe as a later visual enhancement. | Approved by owner, 2026-12-01 |
| D-08 | Gesture scope | Start with one hand. Consider two-hand gestures only after the first gestures work reliably. | Approved by owner, 2026-12-01 |
| D-09 | Gesture thresholds | Keep thresholds configurable and tune them with actual webcam trials. Do not describe proposed values as measured. | Needs device testing |
| D-10 | Device and performance | Record the laptop, browser and webcam used, then test the smallest camera prototype and its camera-off path. | Needs device testing |
| D-11 | Pantry concept | Leave it out of the hackathon MVP so Gilded Abyss can focus on budgets, expenses, subscriptions and runway. | Approved by owner, 2026-12-01 |
| D-12 | Character audio | Keep character audio optional. Captions and lightweight original or licensed sound are enough for the first build. | Approved by owner, 2026-12-01 |
| D-13 | Video editor | Use an editor already installed and familiar rather than adding a new tool to the schedule. | Decide when producing the demo |
| D-14 | Kiro demo evidence | Show only Kiro artifacts and capabilities that exist and have actually been used. Custom MCP or agents are optional. | Ongoing accuracy requirement |
| D-15 | Kiro contribution claims | Describe the concrete work Kiro performs; do not claim the project could not be built without it. Keep tool contributions accurate. | Ongoing accuracy requirement |
| D-16 | Build order | Work in vertical slices. Test a camera-to-task interaction before expanding gesture or animation scope; prioritize mouse and touch if the camera path is not stable. | Needs implementation and testing |
| D-17 | Character roles | Keep Nyxara and Aevaryn distinct, and make Tick's reactions depend on actual application state. | Approved by owner, 2026-12-01 |
| D-18 | Published thresholds and test claims | Publish measured thresholds and performance claims only with their test conditions and results. | Needs testing before publication |

## Work that needs implementation or evidence

These are not complete just because they are listed here:

- Create the two independently runnable apps and shared package boundaries; verify each app starts and uses the shared contracts and engine.
- Implement deterministic rewind and future simulation; verify that projections never change the real event log.
- Give task and budget projections useful, domain-specific explanations.
- Implement camera permission, denial, revocation and camera-off behavior.
- Test local landmark detection, open-palm and pinch/release stability, tracking loss and accidental triggers on the actual device.
- Connect a caught Drifter to a real task action and verify that gesture and mouse/touch issue equivalent commands.
- Build a replay harness for recorded landmark sequences and measure performance with the camera and particles enabled.
- Complete judge walkthroughs with the camera both off and on.
- Verify the offline demo seed and reset, deployment, demo video and submission before claiming them complete.

## Next checkpoints

1. Review and mark the product decisions above as approved, changed or deferred. Status: D-01 to D-04, D-06 to D-08, D-11, D-12 and D-17 approved on 2026-12-01; the rest keep the statuses shown.
2. Have Kiro prepare the Application Foundation specification for review before implementation. Status: drafted by Kiro and reviewed by the owner; Tasks 1 to 3 are committed and pushed (latest `c0df073`). Tasks 4 to 10 are implemented in the working tree and not yet committed. Decisions are traced as Q-numbers in `.kiro/specs/application-foundation/requirements.md`.
3. After the foundation is approved, implement the two-app skeleton, shared boundaries and baseline checks; record actual command results. Status: done in the working tree; results are in `docs/KIRO_USAGE.md`.
4. Run the device feasibility check before committing to gesture scope or publishing performance claims.

## Deferred unless the core path is working

- Snapshots, unless replay profiling shows a need.
- Two-hand gestures, until one-hand gestures are stable.
- Astrolabe controls, until the timeline works end to end.
- Custom MCP, Powers, extra agents, pantry work and elaborate character animation, unless they directly support a working product slice and there is time to integrate them.
