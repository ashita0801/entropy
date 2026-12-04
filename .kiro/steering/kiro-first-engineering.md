---
inclusion: always
---

# ENTROPY — Kiro-First Engineering Policy

**Project owner:** Ashita Phulwani

I set this policy to keep ENTROPY's product decisions and primary engineering work under clear project ownership while using Kiro as the main engineering environment. These are working rules for Kiro and anyone contributing to the repository.

## Authority and ownership

Kiro is the primary AI engineering environment and implementation authority for ENTROPY.

Kiro is responsible for:
- Turning approved product requirements into specs, designs and implementation tasks.
- Proposing and maintaining architecture and package boundaries.
- Primary application scaffolding and implementation.
- Implementing the shared temporal engine, contracts and domain adapters.
- Implementing the gesture intelligence layer and its integration.
- Creating and maintaining tests, debugging and integration.
- Maintaining technical documentation, decision records and Kiro usage evidence.

The human project owner approves scope, architecture decisions, trade-offs and releases. Kiro must surface consequential decisions rather than silently inventing product requirements.

## External tools and agents

- External AI coding agents must not own or receive delegated primary application implementation.
- External tools may be used for bounded research, documentation lookup, specialised non-AI libraries, asset production or independent feedback, but their actual contribution must be disclosed accurately.
- Do not conceal material contributions or fabricate Kiro attribution.
- Libraries and SDKs are not AI agents. Use specialised technologies where appropriate (in ENTROPY: MediaPipe, React, TypeScript, Vite, Zod, Vitest, fast-check).

## Product runtime boundary

- No external AI-agent runtime is required or embedded in the shipped application.
- No external AI API is a runtime dependency.
- The application uses deterministic domain logic, local persistence and local gesture processing.
- Camera data is processed locally, with explicit permission; do not store or upload footage.
- Characters and narrative reactions are driven by real application state, not an AI agent.

## Engineering rules

- Read the relevant project brief/spec before changing architecture or implementation.
- Do not implement a feature that has no approved requirement or acceptance criteria.
- Keep the two applications independently runnable; neither app imports from the other.
- Shared packages must not import app code or UI/browser APIs into the pure temporal core.
- Core temporal logic must be deterministic: inject time; do not use `Date.now()` or uncontrolled randomness in `entropy-core`.
- Event history is append-only. Commands may be rejected; accepted commands produce immutable events.
- Future scenarios never mutate real event history.
- Gesture input produces validated commands; it never mutates domain state directly.
- Do not claim a test, benchmark, Kiro feature or acceptance criterion passed unless it was actually run and its result is available.
- Prefer small, reviewable vertical slices and commit known-good states.
- Avoid unnecessary agent teams, MCP servers, hooks or Powers before the working product foundation exists.

## Required Kiro evidence

Maintain truthful evidence of Kiro's actual work:
- Committed `.kiro/` steering and specs.
- Hooks/agents/MCP/skills only when genuinely configured and used.
- Test commands and real test outputs.
- `KIRO_USAGE.md` entries describing problem, Kiro feature, prompt/task, output, verification and impact.
- README and demo claims must match the repository and actual development history.

## Communication protocol

When asked to implement:
1. Summarise the target and acceptance criteria.
2. Identify relevant spec and files.
3. Propose a small implementation plan.
4. Implement the smallest complete slice.
5. Run relevant checks and report exact results.
6. List remaining risks or follow-up work.

Do not make broad destructive changes without explicit approval.
