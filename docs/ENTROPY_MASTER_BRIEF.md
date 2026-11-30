# ENTROPY — Master Project Brief

**Project:** ENTROPY: The Myth of the Last Hour  
**Hackathon:** Kiroween 2026 - Skeleton Crew  
**Project owner:** Ashita Phulwani  
**Status:** Product direction and constraints. Proposed technical details still need review and validation.

This brief captures the product I want to build for Kiroween. I want the project to make the effects of postponed tasks and overlooked recurring costs visible, while letting people explore how a different choice could change what comes next.

## 1. Product in one sentence

ENTROPY is a dark-fantasy world containing two independently runnable applications—**Clockspire** for tasks and attention, and **Gilded Abyss** for budgets and recurring expenses—powered by one shared deterministic temporal engine.

**Tagline:** Time does not disappear. It is consumed.

## 2. The problem and product promise

People lose control of time, attention and money through postponed tasks and forgotten recurring costs. ENTROPY makes these patterns visible and actionable.

The user can:
- Manage tasks, priorities and focus in Clockspire.
- Manage budgets, expenses and subscriptions in Gilded Abyss.
- Reconstruct past state and simulate future state through a shared Observatory.
- Interact physically through the optional, locally processed **Hand of Time** camera experience.
- Use mouse, touch and keyboard alternatives throughout.

The story must emerge from real application state. Visual effects must never pretend that an action happened when the underlying domain state did not change.

## 3. Product structure

### Two independent apps

- `apps/clockspire` — tasks, priorities, focus sessions and (if time permits) the Hollow Archive.
- `apps/gilded-abyss` — budgets, income, expenses, recurring subscriptions and financial projections.

Each app must start independently. Neither app may import from the other.

### Shared packages

- `packages/entropy-contracts` — shared event/command/policy types and identifiers.
- `packages/entropy-core` — pure TypeScript event replay, reducers, projections and explanations.
- `packages/entropy-world` — shared characters, narrative state and world reactions.
- `packages/entropy-ui` — shared reusable interface primitives, if justified.

Apps depend on shared packages; shared packages must not depend on apps.

## 4. Temporal engine — core technical idea

`Immutable Events + Versioned Policies + Timestamp = Reconstructed State`

\[
S(t) = f(E_{\leq t}, P_v, t)
\]

- The append-only event log is the source of truth.
- Commands request actions; accepted commands produce immutable events.
- Current and historical state is derived by replaying events up to a supplied timestamp.
- Future projections use hypothetical scenario inputs and must not write to real history.
- Domain policies are versioned and explain how events become domain-specific metrics.
- Time is injected as a parameter. Core logic must not read `Date.now()` or use uncontrolled randomness.

Do not impose one generic decay formula across tasks and money. Task risk, workload, focus, spending runway and subscription leakage require domain-specific policies.

## 5. Non-negotiable invariants

1. Same event history + same policy version + same timestamp = same state.
2. Historical rewind reconstructs the past without mutating the log.
3. Future simulation never appends hypothetical events to real history.
4. Policy versions are explicit and reproducible.
5. Event history is append-only and immutable.
6. Demo seed and reset are deterministic.
7. Both apps interpret shared contracts and engine output consistently.
8. Gesture and mouse/touch paths issue equivalent validated commands; neither mutates state directly.

## 6. Hand of Time — signature interaction

Camera use is optional and permission-based. Hand tracking runs locally; camera footage is not stored or uploaded.

Pipeline:

`Camera → MediaPipe Hand Landmarker → Landmark Normalisation → Gesture State Machine → Confidence/Stability Checks → Interaction Controller → Validated Command → Turning Engine → Visual/Character Response`

Start with three gestures:
- **Open palm:** attract/move temporal particles.
- **Pinch:** grab/catch a Drifter or select an object.
- **Release pinch:** drop, restore or release the object.

Closed-fist freeze and two-hand/astrolabe controls are stretch goals only after the first three gestures are reliable.

Every camera interaction needs mouse, touch and keyboard alternatives. A judge must be able to complete the walkthrough with camera disabled.

## 7. Story and world

- **Nyxara:** Last Archivist and guide.
- **Aevaryn:** Keeper of the Turning.
- **Tick:** clockwork raven companion; dry humour and state-aware reactions.
- **The Drifters:** manifestations of postponed tasks.
- **Morvex:** collector/broker representing unnoticed recurring financial leaks.
- **The Null:** manifestation of unmade choices; weakened by conscious choices, not combat.

The five stages of the Turning are Creation, Growth, Decay, Dissolution and Rebirth. The ending is non-violent: protect one meaningful commitment and consciously release one thing that no longer deserves time or resources.

Character reactions must be driven by actual application state.

## 8. Experience sequence

1. **Threshold:** cinematic but skippable entrance; no autoplay audio; visitor chooses a realm.
2. **Clockspire:** create/edit/complete tasks, change priorities, run focus sessions, catch a Drifter and resolve the associated task.
3. **Gilded Abyss:** record income/expenses, manage subscriptions, cancel a leak and see projections change.
4. **Observatory of Turning:** move through past, present and future; inspect events and see both apps update from the same engine.
5. **Conscious Choice:** protect one item and release another; record both choices and show the world responding.

## 9. Quality requirements

- Demo works offline with deterministic seed/reset.
- No account or external AI API is required at runtime.
- Camera permission is optional; camera-off path remains complete.
- Audio is user-initiated, muteable and appropriately licensed.
- Intro is skippable; user can reach a working app quickly.
- Prefer lightweight 2D/2.5D character animation; add 3D only where performance is measured.
- Respect reduced-motion preferences and provide a fallback if WebGL is unavailable.
- Test on the actual development laptop and webcam; do not claim performance figures that were not measured.

## 10. Kiro-first engineering policy

Kiro is the primary AI engineering environment and implementation authority for the project. I expect Kiro to own the core specifications, architecture, scaffolding, primary implementation, tests, debugging, integration and technical documentation.

Other tools and libraries may be used for their specialised capabilities (for example, MediaPipe for hand landmarks, Three.js for rendering, GitHub for source control and Vitest/Playwright for testing). External AI coding agents must not own primary implementation work or silently contribute code.

Do not misrepresent tool contributions. Record actual use accurately. Kiro's role must be substantive and visible through committed `.kiro` configuration, specs, steering, hooks/agents where implemented, test evidence and a truthful Kiro usage report.

## 11. Definition of a meaningful interaction

An interaction is not complete merely because an animation plays. It must:
1. Be understandable and accessible.
2. Produce a validated command.
3. Change real domain state through the shared engine where appropriate.
4. Be reflected in projections/timeline.
5. Trigger a visual or character response derived from that state.
6. Have a reliable non-camera alternative when it uses hand tracking.

## 12. Delivery priorities

**P0:** repository/workspace foundation, two independent apps, shared contracts and core engine, task and budget vertical slices, deterministic demo seed, shared timeline, functional mouse/touch paths, core tests.

**P1:** hand-tracking prototype and one meaningful Drifter interaction, polished visual identity, character reactions, local persistence, Kiro evidence.

**P2:** advanced astrolabe, extra gestures, fully animated cast, advanced MCP/Power/agent orchestration, pantry concept and other stretch features.

Do not let optional Kiro infrastructure or elaborate cinematics delay a working end-to-end product.
