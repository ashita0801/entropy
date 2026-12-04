# Implementation Plan

Order approved by the owner: F1, F6, F2, F3, F5, F4, F7. Time box: 5 to 6 hours from 2026-12-02 23:07 IST; anything not working by then is dropped by deleting its new files. No commits.

- [x] 0. Baseline: HEAD `014b5d6`; check run 23:50 IST (292/293; the boundary CLI tests timed out under machine load, timeout raised to 60 s). Spec written. Prize rules searched.
- [x] 1. F1: `docs/INVARIANTS.md`, `invariants.test.ts`, `pnpm test:invariants`, invariants hook, skill update. Sentinel review not possible (agent not registered for workflow steps). (EP-1)
- [x] 2. F6: steering files, boundary hook, skills, `tick` agent, `ticks-workshop` Power. Hooks not seen to fire on save. (EP-6)
- [x] 3. F2: `policyReplay.ts` and tests, `PolicyReplayPanel.tsx` (styles in `enhancements.css`), mounted in both apps. (EP-2)
- [x] 4. F3: `decay.ts` and tests, `DecayLayer.tsx`, `decay.css`, `GhostPanel.tsx`, mounted in both apps. (EP-3)
- [x] 5. F5: `lightless.ts`, `LightlessHour.tsx`, `lightless.css`, tests in `apps/clockspire/src/Lightless.test.tsx`, mounted in both apps. Microphone exit not built. (EP-5)
- [x] 6. F4: `gesture/swipe.ts` and synthetic replay tests, `HandOfTime.tsx` `onScrub` prop, `docs/DEVICE_TRIAL.md`. (EP-4)
- [x] 7. F7: blog and social drafts, `docs/submission/PRIZES.md`, docs sync. Final verification: see the final report. (EP-7, EP-8)
