# Requirements Document

## Introduction

This is the requirements document for the **Kiro Capabilities** spec of ENTROPY: making the post-foundation use of Kiro hooks, MCP, a project Skill, a project agent and Powers a required, verifiable engineering objective (section 1).

**Status:** Owner-approved direction (2026-12-01). KC-1 to KC-5 are used and verified, and steering loading is confirmed. Evidence is in `docs/KIRO_USAGE.md` ("Hooks and other Kiro capabilities"). No capability is counted as adopted on configuration alone.

## 1. Purpose and boundaries

After the foundation, adopting Kiro capabilities is a required, verifiable engineering objective. It runs in parallel with product work and stays lightweight: each capability must do a bounded, useful job on this repository.

- Kiro remains the primary implementation authority (steering policy).
- Every capability is a development-time tool. None becomes a runtime dependency of either app or any shared package, and none is imported by product code.
- The foundation rule K-4 ("no capabilities during the foundation") stays as a historical record; this spec sets the post-foundation requirement.
- A capability counts only when it is configured, triggered or used on real work, and verified. Configuration alone is not adoption.

## Glossary

- **Hook**: a `.kiro/hooks/<id>.json` definition that runs a command or prompt when a trigger event fires (KC-1).
- **MCP server**: an external tool server configured in `.kiro/settings/mcp.json`; here Context7, for documentation lookup (KC-2).
- **Skill**: a `SKILL.md` with `name` and `description` front matter, loaded on demand (KC-3).
- **Agent**: a custom agent definition in `.kiro/agents/`; here Sentinel, read-only (KC-4).
- **Power**: an installable Kiro package of tools and guidance (KC-5).
- **Configured / triggered or used / verified**: the three separate evidence states recorded for each capability (KC-6).

## 2. Requirements

| ID | Requirement |
|---|---|
| KC-1 | **Hook.** A Kiro `PostFileSave` hook (`.kiro/hooks/core-tests-on-save.json`, `version: "v1"`) for `.ts` files under `packages/entropy-core/src/`, with the command `node scripts/hook-core-tests.ts`, which runs the package's own `test` script through npm (`pnpm` is not on the Kiro app's PATH and Corepack cannot run pnpm 12) and writes the output to `logs/core-tests-on-save.log`, because Kiro does not show this trigger's output in chat. Trigger it with a real edit and observe its result. |
| KC-2 | **MCP.** Configure Context7 at workspace level in `.kiro/settings/mcp.json` using `https://mcp.context7.com/mcp`; perform a real library-documentation lookup and record its actual result. |
| KC-3 | **Skill.** Create and use the focused `temporal-invariant-check` Skill for a bounded temporal invariant review. |
| KC-4 | **Agent.** Create and use Sentinel as a read-only reviewer for temporal invariants, package boundaries and test evidence. Explicitly attach `temporal-invariant-check` through its `resources` configuration (`skill://` URI). Defined as `.kiro/agents/sentinel.md` with `tools: ["read"]`. |
| KC-5 | **Power.** Evaluate available Powers for relevance. The prior owner/Kiro report identified Postman as installed, but this project has no HTTP API; do not install or claim use of an irrelevant Power. Record the actual availability and conclusion. |
| KC-6 | **Evidence.** Each capability gets a `docs/KIRO_USAGE.md` entry stating: configured (what and where), triggered or used (when, on what task), verified (how, with the observed result), and impact. Anything not done is marked as not done. |
| KC-7 | **No runtime coupling.** `pnpm check:boundaries` and the app builds still pass, and no app or package manifest gains a dependency introduced for a capability. |

## 3. Acceptance criteria

| ID | Check |
|---|---|
| KCA-1 | The hook file exists; a real trigger is shown (the event and the command it ran); its result is recorded, including at least one run where it reported a failure or confirmed a pass on real code. |
| KCA-2 | The MCP configuration exists; one lookup is recorded with the question, the source returned and the change it informed. |
| KCA-3 | The Skill exists and was used on one real task; the resulting change passed `pnpm check`. |
| KCA-4 | The agent definition exists and was used on one real task; its output and how it was acted on are recorded. |
| KCA-5 | The Power evaluation is recorded: either used (with KC-6 evidence) or not applicable (with the reason). |
| KCA-6 | `docs/KIRO_USAGE.md` has a KC-6 entry for each of KC-1 to KC-5, and the "Hooks and other Kiro capabilities" section reflects them. |
| KCA-7 | `pnpm check` exits 0 and no product manifest changed for a capability. |

## 4. Open points for the owner

The owner approved the hook trigger and command, workspace Context7, the Skill name and the read-only Sentinel scope on 2026-12-01. The hook was triggered and verified on 2026-12-01. Nothing remains open in this spec.
