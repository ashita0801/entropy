# Requirements Document

## Introduction

This is the requirements document for the **Application Foundation** spec of ENTROPY: the pnpm workspace, the two independently runnable apps (Clockspire and Gilded Abyss), the shared package skeletons, TypeScript and script conventions, the test runner, the architecture-boundary check and the `.kiro` spec layout (section 1).

**Status:** DRAFT, revised after owner answers to Q-1 to Q-18 (section 9). Owner decisions are recorded. The spec was committed in the baseline (now `41989f6`) and pushed; it has not had a final owner sign-off as a whole. Tasks 1 to 10 are done as recorded in `tasks.md`; Tasks 4 to 10 are committed in `2c0af7f` and pushed. Acceptance status is in section 8.
**Drafted by:** Kiro (IDE agent session). **Decisions and approvals by:** the project owner, Ashita Phulwani. Items labelled OWNER below are the owner's decisions; Kiro recorded them.
**Sources read:** `.kiro/steering/kiro-first-engineering.md`, `docs/ENTROPY_MASTER_BRIEF.md`, `docs/OPEN_ITEMS_AND_EOD_PLAN.md`, `docs/TEMPORAL_ENGINE_HANDBOOK.md`, `docs/KIRO_USAGE.md`, plus the current repository state.

## How to read this document

Each item carries one label.

- **[DOC]** Required by an existing project document (brief, handbook, steering, open-items register). The source is cited.
- **[OWNER]** A decision or instruction by the project owner, given in this review process and traced by its Q-number in section 9. Kiro recorded it; the owner made it.
- **[REC]** Kiro's recommendation. Not required; the owner may change it.
- **[OPEN]** Unresolved. Needs an owner decision before implementation (see section 9).

Acceptance steps (section 8) describe how a check is observed; their current status is at the top of section 8. The Task 1 probes ran in a temporary project outside the repository; they are tool evidence, not acceptance results.

## Glossary

- **App**: one of the two independently runnable applications, `apps/clockspire` (`@entropy/clockspire`, tasks and attention) and `apps/gilded-abyss` (`@entropy/gilded-abyss`, budgets and recurring expenses) (F-1, F-8).
- **Shared package**: a workspace package under `packages/`: `@entropy/contracts`, `@entropy/core` or `@entropy/world` (P-1).
- **Pure package**: a shared package type-checked without DOM types and held to the no-clock, no-randomness, no-UI rules: contracts, core and world (P-3 to P-8).
- **Boundary check**: the AST-based root command `pnpm check:boundaries` that exits non-zero on a package-boundary or determinism violation (T-4, T-7).
- **Fixture**: an intentionally violating (or clean) sample tree used to test the boundary check (T-5).
- **Acceptance criterion (A-n)**: an observable verification step in section 8.
- **Owner decision (Q-n)**: a decision by the project owner, recorded in section 9.

## 1. Scope

In scope: workspace, two app shells, shared package skeletons, TypeScript and script conventions, a test runner, an architecture-boundary check, and the `.kiro` spec layout.

Out of scope (separate specs, not approved by this one): event catalogue and engine logic, task and budget features, gestures, persistence (Dexie), Observatory, characters and story content, audio, deployment.

## 2. Current repository state (inspected, not changed)

| Item | Observation |
|---|---|
| Git | `main` equals `origin/main`; one commit, `766191f Initial commit`. |
| Working tree when first inspected | `README.md` modified; `.kiro/`, `docs/`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json` untracked. |
| Baseline | 14 files were committed as `56ec6d8` after the owner approved the exact staged diff (SHA-256 `A7B3D51218AB1BBE8298E4E470903526F438CB1F01D0FD2A4627533A31E04176`). They were pushed with the follow-up commit `14d9f2a`. At the owner's instruction, the three project commits were then rebased to reset their author to `ashita0801` and force-pushed with a lease. The rewrite changed only authorship: `56ec6d8` became `41989f6`, `14d9f2a` became `a1230eb`, and Task 2's `46b8ebc` became `41bf376`. |
| Shared packages (Task 3) | `packages/entropy-contracts`, `entropy-core` and `entropy-world` are skeleton packages (`@entropy/contracts`, `@entropy/core`, `@entropy/world`), each with one exported constant and one smoke test. `packages/entropy-ui/src` stays an empty folder, not a package (Q-4). Apps are still empty folders. |
| `docs/STORY_BIBLE.md` | Created by the project owner and part of the baseline. Kiro changed only its formatting (line breaks and inline lists) and marked the Nyxara-opens detail as proposed (D-06), at the owner's request. See "Authorship and edit record" in `docs/KIRO_USAGE.md`. |
| Directories | `apps/clockspire`, `apps/gilded-abyss`, `packages/entropy-contracts/src`, `packages/entropy-core/{src,tests}`, `packages/entropy-ui/src` exist and are empty. `packages/entropy-world` does not exist. |
| `.kiro` | `steering/kiro-first-engineering.md`; empty folders `hooks/`, `settings/`, `specs/01-turning-engine/`. |
| Root `package.json` | When first inspected: placeholder npm-init fields (`main: index.js`, licence `ISC`, empty description, a failing `test` script, no `private`). After Task 2: `private: true`, a description, the `typecheck`, `test` and `build` scripts, the author, licence `MIT`, `engines.node` `">=24.7.0 <25"` and the dev alias `typescript-classic` (`npm:typescript@6.0.3`); `main` is removed. Unchanged: `packageManager: pnpm@12.23.0`, `devEngines`, and the devDependencies `fast-check ^4.11.0`, `typescript ^7.0.2`, `vitest ^5.1.2`, `zod ^4.6.7`. `.nvmrc` contains `24.7.0`. `engines` and `.nvmrc` declare the Node policy; they do not enforce it without enforcement tooling. |
| `pnpm-workspace.yaml` | Globs `packages/*` and `apps/*`. |
| `tsconfig.base.json` | `strict`, ES2022, `Bundler` resolution, `declaration`. No `lib`/`types` restriction. |
| Toolchain on this machine | Node v24.7.0. pnpm 12.23.0 was installed globally with npm during Task 1 (owner approved). The first fresh-shell check failed because the npm global bin directory was not on PATH. The owner then added it to the user PATH (Q-18). A later fresh-shell check, outside and inside the repo, found `pnpm.cmd` there and printed `12.23.0` (exit 0). Corepack 0.34.0 cannot run pnpm 12 (it looks for `pnpm.cjs`; pnpm 12 ships `pnpm.mjs`), so Corepack is not part of the plan. |
| Declared versions (Task 1 evidence) | Unchanged, as the owner confirmed (Q-14). In a temporary project outside the repo: all five exist on the registry and installed together (exit 0); `tsc` 7.0.2 passed a strict-flag project check and rejected a DOM reference under `lib: ["ES2022"]`, `types: []`; Vitest 5.1.2 and fast-check 4.11.0 ran together (3 tests passed); happy-dom 21.0.4 passed a DOM smoke probe. The repository's own code, tests and lockfile install on the real tree have **not** been checked, except that a copy of the existing `pnpm-lock.yaml` passed `--frozen-lockfile`. |
| TypeScript compiler API | `typescript@7.0.2` has no classic compiler API (only `typescript/unstable/*`). `typescript@6.0.3` installed as the dev alias `typescript-classic` passed the four boundary-check fixture groups in the temp project (imports of all forms; `Date.now()`, `new Date()`, `Math.random()`, `performance.now()`; a clean file; the known-limit file). Known limit: aliased function references such as `const now = Date.now; now()` are not detected. Since Task 2 the alias is a root dev dependency, used only by `scripts/check-boundaries.ts` (Task 5). |

## 3. Requirements: workspace and apps

| ID | Requirement | Label | Source |
|---|---|---|---|
| F-1 | The repository is a pnpm workspace containing `apps/clockspire`, `apps/gilded-abyss` and the shared packages under `packages/`. | DOC | Brief s3; workspace file |
| F-2 | Each app can be installed, started in development, built, and tested through its own documented command. | DOC | Brief s3; Open Items "two independent apps" |
| F-3 | Neither app imports from the other, by source path, package name or workspace dependency. | DOC | Steering; Brief s3 |
| F-4 | Each app's documentation (its own `README.md`) lists install, dev, build, test and typecheck commands. | DOC | F-2 |
| F-5 | Each app shell renders a visible page and proves it can import one value from `entropy-contracts` and one from `entropy-core`. No product behaviour. | REC | Open Items: "verify each app ... uses the shared contracts and engine" |
| F-6 | Apps use Vite, React and TypeScript. | REC | Brief names React and TypeScript; bundler not named |
| F-7 | Dev servers use fixed, distinct ports (clockspire 5173, gilded-abyss 5174) with `strictPort`. | REC | Avoids silent port swaps |
| F-8 | Package names use the `@entropy/` scope, for example `@entropy/clockspire`, `@entropy/core`. | OWNER | Owner decision Q-2 |
| F-9 | Each app README gives a `build` command that is exactly the command used in acceptance A-4: `pnpm --filter @entropy/<app> build`. Shared packages have no `build` script (P-10), so the app build must not depend on building them. | OWNER | Owner instruction; P-10 |

## 4. Requirements: shared packages and boundaries

| ID | Requirement | Label | Source |
|---|---|---|---|
| P-1 | Packages exist: `entropy-contracts`, `entropy-core`, `entropy-world`. | DOC | Brief s3; user request |
| P-2 | Apps may depend on shared packages. Shared packages must not depend on apps, by import or by `package.json`. | DOC | Steering; Brief s3; Handbook s2 |
| P-3 | `entropy-contracts` holds types, schemas and identifiers only. No logic, React or browser APIs. | DOC | Handbook s2 |
| P-4 | `entropy-core` is pure TypeScript with no React, DOM, browser API, IndexedDB or UI import. | DOC | Steering; Handbook s2 |
| P-5 | `entropy-core` and `entropy-contracts` contain no `Date.now()`, `new Date()` (no-argument), `Math.random()` or `performance.now()`. | DOC | Steering; Handbook s8 (extended by Kiro to `performance.now()` and `new Date()`) |
| P-6 | `entropy-core` may depend on `entropy-contracts`. `entropy-contracts` depends on no workspace package. | REC | Needed for a clean dependency direction |
| P-7 | `entropy-world` is pure TypeScript, held to the same rules as `entropy-core` (P-4, P-5). It may depend on `entropy-contracts` and `entropy-core`. It must not import app code. Rendering and animation belong in an app or a later UI package. | OWNER | Owner decision Q-3 |
| P-8 | `entropy-contracts`, `entropy-core` and `entropy-world` are each type-checked without DOM types (`lib: ["ES2022"]`, `types: []`), so a DOM reference fails compilation. | REC | Enforces P-3, P-4 and P-7 mechanically; matches `design.md` section 3 |
| P-9 | `entropy-ui` is not created in the foundation. The empty placeholder folder is left alone; no time is spent deleting it. | OWNER | Owner decision Q-4 |
| P-10 | Shared packages are consumed as workspace TypeScript source with no per-package build step. Revisit only if a tool demonstrably cannot consume it. | OWNER | Owner decision Q-5 |
| P-11 | `zod` (`^4.6.7`) is a runtime dependency of `@entropy/contracts`, not a root dependency (Q-19, revised 2026-12-01). Schemas are validation and contracts, not domain logic. | OWNER | Owner decisions Q-6, Q-19 |

## 5. Requirements: conventions and determinism

| ID | Requirement | Label | Source |
|---|---|---|---|
| C-1 | TypeScript `strict` is on everywhere. | DOC | Request item 4 |
| C-2 | Additional strictness: `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`. | REC | Catches errors cheaply before engine code exists |
| C-3 | Each package and app has its own `tsconfig.json` extending `tsconfig.base.json`. | REC | |
| C-4 | Root scripts exist for `typecheck`, `test`, `check:boundaries`, and `build` across the workspace, plus per-app commands via `pnpm --filter`. | REC | |
| C-5 | The root `test` script no longer fails with "no test specified". | DOC | Existing placeholder is an error |
| C-6 | Root `package.json` is `private: true` with no `main`, and its placeholder metadata is corrected. The licence field matches the repository `LICENSE` (MIT). | REC | Metadata currently contradicts the licence file |
| C-7 | Internal dependencies use `workspace:*`. | REC | |
| C-8 | Each package exposes a single public entry (`exports`); deep imports into another package's `src` are forbidden. | REC | |
| C-9 | The foundation does not weaken determinism rules: it adds no clock, random or DOM use to core or contracts and adds a check that fails if one appears. | DOC | Steering; Handbook s8 |
| C-10 | Event history is append-only and gestures issue commands only. The foundation adds no code that conflicts with this, and creates no event or command types. | DOC | Steering; Handbook s9 |

## 6. Requirements: testing and boundary check

| ID | Requirement | Label | Source |
|---|---|---|---|
| T-1 | Vitest is the test runner. Each package and app can run its own tests. | DOC | Brief s10; Usage log |
| T-2 | One smoke test per package and app proves the test setup runs. These tests assert nothing about product behaviour. | REC | |
| T-3 | `fast-check` stays declared at the root but no repository property test is written in the foundation. Compatibility with Vitest was probed in a temporary project (Task 1) and worked; D-05 is resolved on that basis (Q-12). | DOC | Open Items D-05; owner delegation Q-12 |
| T-4 | An architecture-boundary check runs from one root command and exits non-zero on violation. It checks: (a) no app imports another app; (b) no shared package imports `apps/`; (c) no shared package lists an app in `package.json`; (d) core, contracts and world contain no forbidden clock or random calls (P-5); (e) core, contracts and world import no browser or UI package (`react`, `react-dom`, `dexie`, `three`, `@mediapipe/*`); (f) no cross-package deep imports (C-8). Imports and forbidden calls are found by TypeScript AST analysis, not regular expressions. | OWNER | Owner decision Q-7; implements P-2, P-4, P-5, F-3 |
| T-5 | The boundary check is itself tested with fixture files that violate each rule, so a silent pass is detectable. | OWNER | Owner decision Q-7 |
| T-6 | Playwright is not set up in the foundation. | REC | Browser-level tests belong to a later spec; Open Items says avoid extra infrastructure before the foundation works |
| T-7 | The boundary check is a small in-repo script built on the classic TypeScript compiler API, not `dependency-cruiser`. Because `typescript@7.0.2` lacks that API (Task 1), the script imports it from the dev-dependency alias `typescript-classic` (`npm:typescript@6.0.3`). Nothing else uses the alias. | OWNER | Owner decisions Q-7, Q-15 |
| T-8 | Lint and format tooling (ESLint, Prettier) is not added in the foundation. | OWNER | Owner decision Q-10 |

## 7. Requirements: `.kiro` and evidence

| ID | Requirement | Label | Source |
|---|---|---|---|
| K-1 | Specs live in `.kiro/specs/<name>/` with `requirements.md`, `design.md`, `tasks.md`. This spec is `application-foundation`. | DOC | Usage log names `.kiro/specs/application-foundation/` |
| K-2 | Other spec names follow the usage log: `temporal-engine`, `gesture-intelligence`. The empty folder `.kiro/specs/01-turning-engine/` is superseded by `temporal-engine`; it is empty and has no tracked contents. | OWNER | Owner decision Q-8 |
| K-3 | `.kiro/steering/` keeps the current policy. No new steering file is added in the foundation. A tech/structure steering file is proposed only after the layout is approved. | REC | |
| K-4 | No hooks, custom agents, MCP servers, skills or Powers are created in the foundation. `.kiro/hooks/` and `.kiro/settings/` stay empty. This applies to the foundation phase only; afterwards, `.kiro/specs/kiro-capabilities/` makes their adoption a requirement (Q-21). | DOC | Steering: avoid them before the foundation exists |
| K-5 | `.kiro/` is committed (steering and specs), not git-ignored. | DOC | Steering "Committed `.kiro/`" |
| K-6 | `docs/KIRO_USAGE.md` gets an entry only for work that happened and has a recorded result. The current facts for this spec are: drafted by Kiro; reviewed and revised by the owner's decisions Q-1 to Q-18; Task 1 complete as a toolchain probe only; no application code; no acceptance criterion run; baseline, follow-up and Task 2 pushed to `origin/main` (now `41989f6`, `a1230eb`, `41bf376` after the authorship rewrite); Task 3 shared package skeletons done, with A-7 passed; `zod` moved to `@entropy/contracts` (Q-19, revised 2026-12-01). | DOC | Steering; Usage log |
| K-7 | The usage log's `Specifications` and `Verification status` tables are updated with actual results after each implementation task, never before. | DOC | Usage log |
| K-8 | Architecture decision records go in `docs/adr/` once the owner approves a decision. Handbook ADR-1 to ADR-7 stay "proposed" until then. Superseded in practice: decisions are kept as numbered rows in `docs/DECISIONS.md` (see the `write-adr` skill); `docs/adr/` was never created. | REC | Handbook s14 |

## 8. Acceptance criteria

Each criterion lists the observable step. **Status: A-2 to A-13 passed (Tasks 3 to 9; A-11's DOM half in Task 3, its `Date.now()` half in Task 5). A-1 passed on 2026-12-01 on a fresh clone of `2c0af7f`. A-14 approved by the owner on 2026-12-01 after reviewing the evidence log. Results are in `docs/KIRO_USAGE.md`.**

| ID | Criterion | Observable verification (to be run after implementation) |
|---|---|---|
| A-1 | Clean install works. | From a fresh clone, `pnpm install --frozen-lockfile` exits 0; `pnpm-lock.yaml` is unchanged (`git diff --exit-code pnpm-lock.yaml`). |
| A-2 | Clockspire starts alone. | `pnpm --filter @entropy/clockspire dev` serves on port 5173; an HTTP GET returns 200 and the page contains the Clockspire shell marker text. Gilded Abyss is not running. |
| A-3 | Gilded Abyss starts alone. | Same with `@entropy/gilded-abyss` on 5174, Clockspire not running. |
| A-4 | Each app builds alone, using the exact command in its README (F-9). | `pnpm --filter @entropy/clockspire build` and `pnpm --filter @entropy/gilded-abyss build` each exit 0 and produce `dist/`. Also record how the root `pnpm -r build` behaves when shared packages have no `build` script; the root script uses `--if-present` (`pnpm -r --if-present build`) unless the observed behaviour makes that unnecessary. |
| A-5 | Independence holds physically. | In a temporary copy of the repo with `apps/gilded-abyss` deleted, `pnpm install` and the Clockspire build and test pass. Repeat with `apps/clockspire` deleted. |
| A-6 | Each app tests alone. | `pnpm --filter <app> test` exits 0 and reports at least one executed test. |
| A-7 | Each shared package tests and typechecks alone. | `pnpm --filter <package> test` and `typecheck` exit 0. |
| A-8 | Root commands work. | `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm check:boundaries` each exit 0. |
| A-9 | Shared packages import no app code. | `pnpm check:boundaries` exits 0, and a grep for `apps/`, `@entropy/clockspire`, `@entropy/gilded-abyss` in `packages/**` returns nothing. |
| A-10 | The boundary check detects violations. | Each fixture in T-5 makes the check exit non-zero with the file and rule named. |
| A-11 | Core stays free of DOM and clocks. | Adding `document.title` to a core file fails `typecheck`; adding `Date.now()` fails `check:boundaries`. Both temporary edits are reverted. |
| A-12 | The shells use the shared packages. | Each app's smoke test imports from `entropy-contracts` and `entropy-core` and passes; the built bundle includes the shared value. |
| A-13 | Documentation matches behaviour. | Every command in each app README is run exactly as written and succeeds. |
| A-14 | Evidence is honest. | `docs/KIRO_USAGE.md` lists each command run with its date and exit code, and marks anything not run as "Not run". |

## 9. Owner decisions and remaining questions

### Decided by the owner

| ID | Decision | Recorded in |
|---|---|---|
| Q-1 | Check and report exact registry and install results in Task 1. Declared versions stay unchanged until the owner reviews any proposed change. Outcome: Task 1 checked them in a temporary project (see s2); none changed (Q-14). | s2, Task 1 |
| Q-2 | Use the `@entropy/*` scope. | F-8 |
| Q-3 | `entropy-world` is pure TypeScript. | P-7 |
| Q-4 | Do not create `entropy-ui` now. Leave the empty placeholder folder. | P-9 |
| Q-5 | Consume workspace TypeScript source, no per-package builds. Revisit if tools show a need. | P-10 |
| Q-6 | Move `zod` to `entropy-contracts` if schemas there use it. Deferred from Task 2 to Task 3. In Task 3 no schema was added, so `zod` was not moved. Superseded by Q-19 (revised): `zod` is now in `@entropy/contracts`. | P-11, Task 3 |
| Q-7 | Small in-repo boundary check using TypeScript AST analysis, with violation fixtures. | T-4, T-5, T-7 |
| Q-8 | Use `temporal-engine`. The old `01-turning-engine` folder is empty and has no tracked contents. | K-2 |
| Q-9 | Commit the reviewed `README.md` plus existing docs, steering and workspace files as one baseline, without later implementation changes. The owner also asked to see the exact staged file list and diff and to approve that exact baseline before it is committed, and to include `docs/STORY_BIBLE.md` in the baseline scope. Status: done. The owner approved the exact staged diff and the 14 files, including `docs/STORY_BIBLE.md`, were committed as `56ec6d8` and pushed to `origin/main`. | Task 2 |
| Q-10 | Defer lint and format. | T-8 |
| Q-11 | Demo machine is Node v24.7.0. Set the Node policy after checking tool compatibility on it (resolved by Q-13). The owner's permission to use Corepack for pnpm is **superseded**: Corepack could not run pnpm 12 (Q-17), so pnpm was installed with npm instead. | Task 1, Task 2 |
| Q-12 | Decide fast-check compatibility (D-05) from Task 1 results. **Resolved:** the Task 1 probe showed fast-check 4.11.0 working with Vitest 5.1.2 in a temporary project. Handbook ADRs stay proposed until the owner explicitly approves them. | T-3, K-8 |

### Decided after the Task 1 report

| ID | Decision | Recorded in |
|---|---|---|
| Q-13 | Node policy: `engines.node` is `">=24.7.0 <25"` and `.nvmrc` is `24.7.0`, matching the tested demo machine. Applied in Task 2. Both files declare the policy; nothing in the repository enforces it for every contributor or CI. | Task 2 |
| Q-14 | All five declared versions stay unchanged (pnpm 12.23.0, typescript ^7.0.2, vitest ^5.1.2, fast-check ^4.11.0, zod ^4.6.7). | s2 |
| Q-15 | TypeScript 7.0.2 has no classic compiler API. The boundary check uses `typescript@6.0.3` added as a dev dependency under the alias `typescript-classic`, used only by the boundary script. `typescript@7.0.2` stays for project type checks. The alias detected imports and clock and random calls on probe fixtures in a temp project; the real fixtures are still to be written and run in Tasks 4 and 5. | T-7 |
| Q-16 | `happy-dom` for app smoke tests. | Task 6 |
| Q-17 | Owner approved installing pnpm 12.23.0 globally with `npm install -g`, run outside the repository, and verifying `pnpm --version` in a fresh shell. Result: installed (exit 0). `pnpm.cmd --version` printed 12.23.0 by full path. The first fresh-shell check **failed** because the npm global directory was not on PATH; it passed after the owner's PATH change (Q-18). | s2, Q-18 |
| Q-18 | The owner added the npm global bin directory to the user PATH. Kiro did not change PATH. Fresh-shell check afterwards, outside and inside the repo: `where pnpm.cmd` found `pnpm.cmd` in that directory; `pnpm --version` printed `12.23.0`, exit 0. | s2 |

### Decided after Task 3

| ID | Decision | Recorded in |
|---|---|---|
| Q-19 | Revised 2026-12-01 by the owner's later instruction, which supersedes the Task 3 decision to keep `zod` at the root: move `zod ^4.6.7` from the root to `@entropy/contracts` now. TypeScript `^7.0.2`, Vitest `^5.1.2`, fast-check `^4.11.0` and the `typescript-classic` alias stay root dev dependencies. Done: the installed version is 4.6.7 and the lockfile is updated. | P-11, Task 3 |

### Decided on 2026-12-01

| ID | Decision | Recorded in |
|---|---|---|
| Q-20 | The owner approved the app dependencies and versions: React and React DOM `^19.3.1`, Vite `^8.4.0`, `@vitejs/plugin-react` `^6.3.0`, `@types/react` `^19.3.3`, `@types/react-dom` `^19.3.0`, happy-dom `^21.0.4`. | Tasks 6, 7 |
| Q-21 | After the foundation, Kiro capability adoption (hooks, MCP, a custom Skill and agent, Powers) becomes a required, verifiable objective in its own spec, `.kiro/specs/kiro-capabilities/`. K-4 (section 7) stays as the historical foundation-phase rule. | K-4 |

### Still open

No open Q-numbered owner question remains in this register. Both app READMEs exist, and A-13 passed on 2026-12-01. A-1 passed on a fresh clone of `2c0af7f`. A-14 was approved by the owner on 2026-12-01. Handbook ADR-1 to ADR-7 stay proposed.
