# ENTROPY Engineering Log

**Project owner:** Ashita Phulwani

This log records how I use Kiro and other tools on ENTROPY. It is an evidence log, not a list of planned features. I will update it when work has happened and can be described accurately.

## Kiro's role

Kiro is my primary AI engineering environment for ENTROPY. It is intended to lead specifications, architecture, application implementation, tests, debugging, integration and engineering documentation. The project owner approves scope and consequential decisions. Other tools may provide bounded support, which I will disclose here when it materially contributes.

## Authorship and edit record

Authorship below follows the owner's statement of 2026-11-30.

| File | Authored by | Kiro's later edits (this session only) |
|---|---|---|
| `docs/ENTROPY_MASTER_BRIEF.md` | Owner | None. |
| `.kiro/steering/kiro-first-engineering.md` | Owner | None. |
| `docs/OPEN_ITEMS_AND_EOD_PLAN.md` | Owner | D-05 status set to resolved, and checkpoint 2 status text updated. |
| `docs/TEMPORAL_ENGINE_HANDBOOK.md` | Owner | A note explaining the code samples; pseudocode labels on the `stateAt`, `project`, `explain` and `compare` blocks; sketch labels on `DomainAdapter` and `TurningEngine`; the missing Story Bible reference replaced with references to the master brief and `docs/STORY_BIBLE.md`; a sentence on fast-check compatibility in section 11. |
| `docs/STORY_BIBLE.md` | Owner | Formatting only (line breaks and inline lists); the Nyxara-opens detail marked as proposed (D-06) in the Nyxara section, the Threshold section and the open-decisions list. |
| `docs/KIRO_USAGE.md` (this log) | Owner | Kiro added the Kiro work-log entries, the Specifications and Verification rows, the "Task 1 results" section, some tool rows, and this section. |
| `.kiro/specs/application-foundation/*` (three files) | Kiro drafted; scope, architecture choices and approvals are the owner's (Q-numbers) | Not applicable. Revised by Kiro after each owner decision. |

All of these edits are inside baseline commit `56ec6d8`, so git history does not separate them from the owner's text. This table is the record. It covers only Kiro's edits in this session; edits by the owner or other tools are not recorded here.

## Work log

| Date | Work | Tool or capability | Files or output | Verification and status |
|---|---|---|---|---|
| 2026-11-30 | Application Foundation specification drafted from the five project documents and a repository inspection, then revised after owner answers to Q-1 to Q-18 (the Q-numbers are the decision trace in `requirements.md` section 9). Documentation only; no application code. | Kiro (IDE agent session), spec-driven workflow. Drafting by Kiro; scope, architecture choices and approvals are the owner's decisions (traced as Q-numbers in the spec). | `.kiro/specs/application-foundation/requirements.md`, `design.md`, `tasks.md` | Owner reviewed it and approved starting Task 1. No acceptance criterion (A-1 to A-14) has been run. Committed locally in baseline `56ec6d8` after the owner approved the exact staged diff; not pushed. |
| 2026-11-30 | Task 1, toolchain probes (no repository changes). They ran in temporary folders outside the repo; logs are kept outside the repo. See "Task 1 results" below. | Kiro (IDE agent session), shell commands | Temp folders only. One machine change with owner approval: `npm install -g pnpm@12.23.0` (exit 0). Kiro did not change PATH. | Complete as a toolchain probe only. Two probes failed at the time (Corepack with pnpm 12; fresh-shell `pnpm` lookup). The fresh-shell lookup later passed after the owner's PATH change (row below). Nothing in the repository was run or tested. |
| 2026-11-30 | Two documentation-consistency passes at the owner's request, over the three application-foundation spec files, this log, `docs/OPEN_ITEMS_AND_EOD_PLAN.md`, `docs/TEMPORAL_ENGINE_HANDBOOK.md` and `docs/STORY_BIBLE.md` (formatting of line breaks and inline lists only, plus marking the Nyxara-opens detail as proposed, D-06). Documentation only; no application code, dependency, package or workspace change. | Kiro (IDE agent session), file edits and git read commands | Edits to those files, then all 14 baseline files staged and later committed in `56ec6d8`. Two extra end-of-file blank lines were removed from `requirements.md` and `design.md`. | After restaging: `git diff --check` exited 0. `git diff --cached --check` exited 2, with only trailing-whitespace findings: steering file line 31, master brief lines 3 to 5, open-items register line 3 and handbook lines 3 and 4. They appear to be Markdown hard breaks and were left as written. `docs/STORY_BIBLE.md` and the three spec files have no findings. No application test or acceptance criterion was run. |
| 2026-11-30 | `docs/STORY_BIBLE.md` added to the baseline scope. Created by the project owner (owner statement); not Kiro-authored. Kiro's only edits, at the owner's request, were formatting (line breaks and inline lists) and marking the Nyxara-opens detail as proposed (D-06). | Owner-authored; Kiro formatting edits only | `docs/STORY_BIBLE.md` | Committed in baseline `56ec6d8`. |
| 2026-11-30 | Baseline commit of 14 files (README, the five project docs, the steering policy, three spec files and four workspace files). Made by Kiro with the owner's explicit approval of the exact staged diff (SHA-256 `A7B3D51218AB1BBE8298E4E470903526F438CB1F01D0FD2A4627533A31E04176`), after Kiro rechecked that the hash matched. Commit message: "docs: add project brief, steering and application-foundation spec baseline". | Kiro (IDE agent session), git commit under the owner's configured git identity | Commit `56ec6d8` on `main`, one commit ahead of `origin/main`. | Not pushed. No application code. No tests run. |
| 2026-11-30 | Follow-up documentation edit after the baseline: recorded the fresh-shell pnpm result and the Q-18 resolution; recorded the committed state; added the "Authorship and edit record" section below. Documentation only. | Kiro (IDE agent session), file edits | `.kiro/specs/application-foundation/requirements.md`, `design.md`, `tasks.md`, `docs/KIRO_USAGE.md`, `docs/OPEN_ITEMS_AND_EOD_PLAN.md` | Unstaged until the owner approves a commit. No application test or acceptance criterion was run. |
| 2026-11-30 | Fresh-shell pnpm check after the owner added `C:\Users\ashit\AppData\Roaming\npm` to the user PATH (owner action, Q-18). | Kiro (IDE agent session), shell commands | Temp scripts outside the repo | New PowerShell processes with PATH rebuilt from the registry, outside and inside the repo: `where pnpm.cmd` found `C:\Users\ashit\AppData\Roaming\npm\pnpm.cmd`; `pnpm --version` printed `12.23.0`, exit 0. `git status` unchanged by the check. A-13 (README commands as written) is still not run: no app README exists. |
| 2026-11-30 | Kiro-first steering policy. Owner-authored (owner statement). Kiro has not edited it. Whether Kiro loads it has not been verified. | Owner-authored; not Kiro work | `.kiro/steering/kiro-first-engineering.md` | Committed in baseline `56ec6d8`. |

## Specifications

| Specification | Status | Evidence |
|---|---|---|
| Application foundation | Drafted by Kiro; Task 1 complete as a toolchain probe only; Task 2 baseline commit done, root configuration edits not started; Tasks 3 to 10 not started; no application code | `.kiro/specs/application-foundation/requirements.md`, `design.md`, `tasks.md` (committed in `56ec6d8`, local, not pushed). |
| Temporal engine | Planned | `.kiro/specs/temporal-engine/` has no specification yet. |
| Gesture intelligence | Planned | `.kiro/specs/gesture-intelligence/` has no specification yet. |

## Hooks and other Kiro capabilities

No hooks, custom agents, MCP servers, skills or Powers are recorded as configured or used yet. Add an entry only when one exists and its use is verified.

## Task 1 results (toolchain probes, 2026-11-30, Node v24.7.0, Windows)

These ran in temporary projects outside the repository, not against ENTROPY code. They show what the declared tools do. They are not repository checks and not acceptance results. Owner decisions that followed them are noted as such.

| Probe | Result |
|---|---|
| Registry lookup of declared versions | All five exist and are the current `latest`: pnpm 12.23.0, typescript 7.0.2, vitest 5.1.2, fast-check 4.11.0, zod 4.6.7. Declared versions unchanged (owner decision, Q-14). |
| Joint install of the five declared versions | Exit 0 in a temporary project. A copy of the repo's existing `pnpm-lock.yaml` also passed `--frozen-lockfile` (exit 0) in a temp folder. The repository itself was not installed. |
| Corepack 0.34.0 with pnpm 12.23.0 | **Failed:** Corepack looks for `bin/pnpm.cjs`; pnpm 12 ships `bin/pnpm.mjs`. Corepack is not part of the plan. |
| Global pnpm | `npm install -g pnpm@12.23.0` exit 0 (run outside the repo, owner approved). `pnpm.cmd --version` by full path printed `12.23.0`. **First fresh-shell check failed:** `pnpm` was not found, because `C:\Users\ashit\AppData\Roaming\npm` was not on PATH. Kiro did not change PATH. The owner then added it to the user PATH (Q-18), and a later fresh-shell check, outside and inside the repo, printed `12.23.0` (exit 0). |
| `tsc` 7.0.2, strict flags | Exit 0 on a valid file. With `lib: ["ES2022"]` and `types: []`, a file using `document` failed with TS2584, as intended. |
| Vitest 5.1.2 | 3 tests passed (plain, fast-check property, zod schema). fast-check works with this Vitest in a temporary project. The owner delegated the D-05 decision to this result (Q-12); D-05 is resolved on that basis. No repository tests exist. |
| DOM test environments | jsdom 31.0.1 passed but warned it wants Node ^24.15 (machine has 24.7.0). happy-dom 21.0.4 passed a one-test DOM smoke probe. Owner decision: use happy-dom (Q-16). |
| TypeScript 7.0.2 compiler API | The classic API (`ts.createSourceFile`, `ts.ScriptTarget`) is absent from the `typescript` entry. Only `typescript/unstable/*` exists. |
| `typescript@6.0.3` as dev alias `typescript-classic` | Installed next to typescript 7.0.2 (`tsc --version` still 7.0.2). On fixtures it found static imports, `export from`, dynamic `import()` and `require()`, and `Date.now()`, `new Date()`, `Math.random()`, `performance.now()`. It ignored `new Date(0)`, comments and strings. Known limit confirmed: `const now = Date.now; now()` is not caught. 4 of 4 fixture checks passed on the second run. The first run failed on a wrong expected string in my check script, not on detection. These were probe fixtures in a temp folder, not the repository's boundary-check fixtures (Tasks 4 and 5). Owner decision: use this alias (Q-15). |
| Node runs `.mts` directly | Yes, Node 24.7.0 native type stripping, no loader. |
| `pnpm build` behaviour (A-4) | `-r build`, `--filter app build` and `--filter app... build` exit 0 with a package lacking a `build` script. `--filter <that package> build` failed (`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`); with `--if-present` it exited 0. |

## Verification status

| Check | Latest result |
|---|---|
| Type check (repository) | Not run. Only a temporary-project `tsc` 7.0.2 check ran (Task 1). |
| Unit tests (repository) | Not run. Only 3 temporary-project probe tests ran (Task 1). |
| Boundary check (repository) | Not written or run. Probe fixtures only (Task 1). |
| Temporal invariant tests | Not run |
| Independent app startup | Not run |
| Application acceptance criteria A-1 to A-14 | Not run |
| Gesture replay tests | Not run |
| Browser walkthrough | Not run |

## Libraries and tools

| Tool | Intended role | Actual use recorded so far |
|---|---|---|
| React and TypeScript | Application UI and logic | Planned; application code not present yet. |
| MediaPipe | Local hand landmark detection | Planned; not tested. |
| Three.js | Rendering and particles | Planned; not used. |
| Vitest and fast-check | Unit and property-based testing | Declared in the root package configuration. Probed only in a temp project (3 tests passed); no repository tests run. |
| pnpm 12.23.0 | Package manager | Installed globally with npm (owner approved). Found in a fresh shell after the owner's user PATH change (`pnpm --version` printed 12.23.0). No repository command has been run with it yet. Corepack failed. |
| happy-dom and `typescript-classic` (`typescript@6.0.3`) | App smoke-test DOM; boundary-check parser | Owner decisions Q-16 and Q-15. Probed in a temp project only. Not yet in any repository package configuration. |
| Playwright | Browser-level acceptance tests | Planned; not used. |
| Git and GitHub | Version control and hosting | Repository is connected to `origin`. The baseline is committed locally as `56ec6d8`, one commit ahead of `origin/main`; nothing is pushed. |