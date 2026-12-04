---
name: app-experience-review
description: Bounded, read-only experience QA of the ENTROPY apps Clockspire and Gilded Abyss covering independence, journeys, states, accessibility, responsiveness, reduced motion, camera applicability and temporal invariants.
---
# ENTROPY app experience review

Use this skill for a bounded, read-only review of `apps/clockspire` (port 5173) and `apps/gilded-abyss` (port 5174). Do not edit application code, tests, styles, manifests or specs. Report findings; do not fix them. Development-time guidance only.

## Ground rules
- Read first: `.kiro/steering/kiro-first-engineering.md`, `.kiro/specs/temporal-engine/requirements.md` and `tasks.md`, and `docs/KIRO_USAGE.md`. A behavior is a defect only if an approved spec or steering rule requires otherwise. Otherwise report it as a risk or observation.
- Record `git status --short` and HEAD before and after. Do not stage, commit, reset or discard anything. Other people's uncommitted changes are not yours: report them as context.
- Never claim a check passed unless it ran. Label every result with its evidence source: **automated** (script output), **browser/manual** (a real browser you drove), or **static** (source reading). happy-dom tests are automated, not browser evidence. If no browser is available, list browser, device and screen-reader checks as "not run".
- Judge only what an approved spec requires. Camera gestures, shared persistence, the Observatory, policy replay, the Decay and the Lightless Hour are built (see `.kiro/specs/enhancement-pack/`); anything still unbuilt is not a current requirement.

## 1. Independence and shared contracts
1. Neither app imports from the other: search `apps/*/src` for the other app's name and for `../../` relative imports.
2. Each app's `package.json` depends only on the shared packages `@entropy/contracts`, `@entropy/core`, `@entropy/world`, `@entropy/ui` and `@entropy/persistence` via `workspace:*`; shared packages import no app code (`pnpm check:boundaries`).
3. Each app runs alone on its own port: `pnpm --filter @entropy/clockspire dev` and `pnpm --filter @entropy/gilded-abyss dev` (`strictPort`).
4. Run existing scripts only: `pnpm check` and `pnpm build`. Report exact exit codes and test counts.

## 2. Journeys (browser if available, otherwise tests/static, labelled)
**Clockspire:** create a task (title, optional due date, importance) -> change importance -> complete one task and release another -> inspect Active, Overdue and the Hollow Archive (completed and released) -> move the Observatory slider back (read-only) -> use Return to now. Include the optional Threshold introduction (Enter and Skip).
**Gilded Abyss:** record income and an expense -> add a subscription -> inspect Summary totals and the D-02 signals (cost condition, age since added, review-age condition, classification) -> cancel it -> move the Observatory slider back (read-only) -> Return to now.

## 3. States to check for each journey
- Empty: first load with no events (lists, ledger, slider disabled).
- Rejection/validation: empty title, bad amount (`abc`, `0`, negative), empty label or name; the message appears and nothing is appended.
- Success: the message appears, form fields reset, counts and chronicle update.
- Historical: every command control (fieldset, per-item selects, Complete, Release, Cancel) is disabled, state matches the chosen `asOf`, and the chronicle shows only events up to it. Rewinding then returning leaves the event log unchanged.

## 4. Accessibility
- Every input has a programmatic label; icon-like or repeated buttons carry specific names (for example "Complete <title>").
- Heading order and landmarks (`main`, `header`, `footer`, `section` with `aria-labelledby`).
- Keyboard: Tab order follows visual order; Enter submits forms; Space/Enter activates buttons; the range slider responds to Arrow, Home and End keys and exposes `aria-valuetext`.
- Visible focus on every control, including on dark backgrounds, and when the Threshold hands focus to the heading.
- Disabled controls are actually disabled in historical view, not just styled.
- Status vs error: success uses `role="status"`, errors use `role="alert"`; the timeline status is announced. Note that nothing has been tested with a screen reader unless you did so.
- Colour contrast of the muted text on panel backgrounds (static estimate only unless measured).

## 5. Responsiveness and motion
- Check 320, 768 and 1280 CSS px: no horizontal scroll, readable forms, usable controls (about 44 px touch targets where practical), `dl.signals`/`dl.summary` and long titles wrap. Browser required; otherwise "not run".
- Reduced motion: search for `animation`, `transition`, `@keyframes` and `prefers-reduced-motion`. If an app has no motion, record that. Do not add motion. If motion exists, confirm the reduced-motion media query disables all of it and that nothing important depends on it.

## 6. Camera and gestures
Search for `getUserMedia`, `mediaDevices`, `camera`, `MediaPipe`, `permissions`. If absent, report "not implemented in this slice / not applicable". That is not a defect. If present, assess: explicit opt-in before any request; denial and revocation handled; local-only processing, no frame storage or upload; a visible camera-off state; equivalent pointer, touch and keyboard paths; gesture input only produces validated commands.

## 7. Temporal invariants
- State is derived at the supplied `asOf` from the event log; apps read the clock and pass it in; core does not.
- Historical rewind is read-only; the event log is append-only and rejected commands write nothing.
- Subscription "age" is age since added, not a recorded review. The D-02 cost condition and review-age condition are shown separately. Classification as a leak never cancels; only the Cancel command does.
- Commitments are not deducted from the recorded balance.
- For deeper core checks use the `temporal-invariant-check` skill.

## 8. Report format
List **Confirmed findings** first, then **Risks**, then **Checks not run**. For each finding give: severity (High/Medium/Low), app, file and line, reproduction steps, expected vs actual, evidence source (automated, browser/manual, static), and the minimal recommendation. Close with the commands run and their exact results, and the before/after git status.
