# Application Foundation: Tasks

**Status:** DRAFT, drafted by Kiro; scope and decisions are the owner's (traced by Q-number in `requirements.md` section 9). Task 1 is ticked below as complete **as a toolchain probe only**. Task 2 is ticked as complete, with the deferrals it lists. Task 3 is ticked as complete. Tasks 4 to 10 are ticked as complete (2026-11-30 to 2026-12-01; committed in `2c0af7f` and pushed). Zod is in `@entropy/contracts` (Q-19, revised 2026-12-01). A box is ticked only after the command has run and its result is recorded in `docs/KIRO_USAGE.md`. Acceptance: A-1 to A-13 passed (A-1 on a fresh clone of `2c0af7f`); A-14 approved by the owner (2026-12-01).

Dependencies: Tasks 2 and 3 are done (see below). Commit hashes cited in these records before 2026-11-30's history rewrite map as follows: `56ec6d8` became `41989f6`, `14d9f2a` became `a1230eb`, and the Task 2 commit `46b8ebc` became `41bf376`. Task 5 uses the `typescript-classic` alias (Q-15), which Task 2 installed. Task 6 uses `happy-dom` (Q-16). `pnpm` is on the owner's user PATH (Q-18), so README commands can be run as written once they exist.

Tasks are in dependency order. Each task lists the requirements it serves and how it is verified.

- [x] **1. Verify the toolchain (report only; no repository changes).** Complete as a toolchain probe, with the exceptions below.
  Scope as run, in temporary directories outside the repo on Node v24.7.0: registry lookup and a joint install of the five declared versions; `tsc` with the C-2 strict flags and a DOM-reference rejection; a Vitest run with a fast-check property and a zod schema; jsdom and happy-dom probes; a `.mts` script run by Node's native type stripping; classic compiler API availability, including fixture checks with the `typescript-classic` alias (`typescript@6.0.3`); `pnpm build` behaviour for a package without a `build` script; a global pnpm install; and a `--frozen-lockfile` install of a copy of the current lockfile. Results are in `docs/KIRO_USAGE.md` ("Task 1 results"). Declared versions were unchanged (Q-14).
  Not achieved or not done, and not claimed:
  - Corepack could not run pnpm 12 (`pnpm.cjs` versus `pnpm.mjs`). The earlier plan to enable Corepack is obsolete and was not used.
  - The first fresh-shell check could not find `pnpm`, because the npm global directory was not on PATH. Kiro did not change PATH. The owner added it (Q-18), and a later fresh-shell check printed `12.23.0` (exit 0), outside and inside the repo.
  - TypeScript 7.0.2 has no classic compiler API. A walk of call expressions through `typescript/unstable/sync` was not completed; the `typescript-classic` alias was used instead.
  - The alias does not detect aliased function references such as `const now = Date.now; now()`.
  - The Vitest root or workspace configuration form was not chosen; only single-file runs were done.
  - No repository code, test or acceptance criterion was run.
  Serves: Q-1, Q-11, Q-12, T-3, T-7. Verify: results table in `docs/KIRO_USAGE.md`; probe logs are outside the repository.

- [x] **2. Baseline commit, then root configuration.** Complete, with the deferrals listed at the end of this task. The baseline (`56ec6d8`) and a documentation follow-up (`14d9f2a`) are pushed to `origin/main`. The root configuration edits are in the Task 2 commit.
  Done as recorded in `docs/KIRO_USAGE.md` ("Task 2 results"): root `package.json` now has `private: true`, a description, the `typecheck`, `test` and `build` scripts (`pnpm -r --if-present <script>`), the author, the MIT licence, `engines.node` `">=24.7.0 <25"` and the `typescript-classic` dev alias. `main` is removed. `.nvmrc` contains `24.7.0`. `tsconfig.base.json` has the C-2 flags. `pnpm-lock.yaml` is regenerated for the alias. `engines` and `.nvmrc` declare the Node policy. They are not relied on to enforce it for every contributor or CI. How pnpm reacts to a Node version outside the range was not tested.
  Deferred, not done in Task 2:
  - Zod's move to `entropy-contracts` (Q-6, P-11) moves to Task 3, when schemas exist. (Done 2026-12-01 under Q-19, revised.)
  - The `check:boundaries` and `check` root scripts (C-4) come with Task 5 and Task 9. (Both done.)
  - The alias is installed, but no integrated boundary-script test uses it yet (Tasks 4 and 5).
  - The root `typecheck`, `test` and `build` commands ran but reported "No projects matched the filters". They were no-ops, not package passes, because no workspace package exists yet.
  First, commit one baseline with no later implementation changes (Q-9, approved). Explicit baseline scope: the reviewed `README.md`; `docs/` (`ENTROPY_MASTER_BRIEF.md`, `OPEN_ITEMS_AND_EOD_PLAN.md`, `TEMPORAL_ENGINE_HANDBOOK.md`, `KIRO_USAGE.md` and `STORY_BIBLE.md`, added at the owner's request); `.kiro/steering/kiro-first-engineering.md`; `.kiro/specs/application-foundation/requirements.md`, `design.md` and `tasks.md`; and the workspace files `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json`. `docs/KIRO_USAGE.md` is included with the Task 1 results already recorded. Before committing, show the exact staged file list and staged diff and wait for the owner's explicit approval of that exact baseline; show `git status` before and after. Root configuration edits happen only after the baseline commit. Status: baseline committed as `56ec6d8` at the owner-approved staged-diff SHA-256 `A7B3D51218AB1BBE8298E4E470903526F438CB1F01D0FD2A4627533A31E04176`. Next, correct root `package.json` (private, metadata, MIT, scripts, `engines.node` `">=24.7.0 <25"` and `.nvmrc` `24.7.0` per Q-13, the `typescript-classic` alias dev dependency per Q-15; the five declared versions unchanged per Q-14), extend `tsconfig.base.json` (C-2), apply Q-6 (zod placement), and use `temporal-engine` as the next spec name (Q-8; the old empty folder is left on disk, since it has no tracked contents).
  Serves: C-2, C-4, C-5, C-6, K-5. Verify: `pnpm install` succeeds; `git status` shows only intended changes.

- [x] **3. Shared package skeletons.** Complete. Zod was kept at the root in Task 3 and moved to `@entropy/contracts` on 2026-12-01 (Q-19, revised).
  Create `entropy-contracts`, `entropy-core`, `entropy-world` with `package.json`, `tsconfig.json`, a single exported constant each, and a smoke test. Apply the `lib`/`types` restriction to core, contracts and world (all pure, Q-3). No `build` script (Q-5). `entropy-ui` is not created (Q-4). Apply Zod's placement (Q-6, P-11), deferred from Task 2: move `zod` to `entropy-contracts` if a schema there uses it; otherwise leave it at the root and raise its removal with the owner.
  Done as recorded in `docs/KIRO_USAGE.md` ("Task 3 results"):
  - `@entropy/contracts`, `@entropy/core` and `@entropy/world` exist. Each has one `exports` entry pointing at `src/index.ts`, `sideEffects: false`, `typecheck` (`tsc --noEmit -p tsconfig.json`) and `test` (`vitest run`) scripts, and no `build` script.
  - Each exports one constant (`CONTRACTS_PACKAGE`, `CORE_PACKAGE`, `WORLD_PACKAGE`) and has one smoke test.
  - Each `tsconfig.json` extends `tsconfig.base.json` and sets `lib: ["ES2022"]`, `types: []` and `noEmit: true`.
  - No package depends on another yet, so P-6 and C-7 (`workspace:*` links) are not exercised; the first real cross-package link comes with the apps (Tasks 6 and 7).
  - `pnpm-lock.yaml` gained three empty importer entries.
  Zod (Q-6, P-11, Q-19): no schema exists in `entropy-contracts`, so `zod` was **not** moved. The owner first decided to keep it at the root until the first schema existed (Q-19). Superseded on 2026-12-01: the owner's later instruction moved it to `@entropy/contracts` (Q-19, revised).
  Serves: P-1, P-3, P-4, P-6, P-7, P-8, P-10, C-3, C-7, C-8, T-1, T-2. Verify: A-7 (passed, see `docs/KIRO_USAGE.md`).

- [x] **4. Boundary-check tests first.** Complete.
  Write fixtures and tests for rules B1 to B6 expecting failure for each violation, a clean case expecting success, and fixtures documenting known AST-check limits (aliasing, computed access).
  Serves: T-5, A-10. Verify: tests fail for the right reason before the script exists.
  Done as recorded in `docs/KIRO_USAGE.md` ("Tasks 4 and 5 results"): eight fixture roots under `scripts/fixtures/boundaries/` (one per rule B1 to B6, `clean`, `limits-not-detected`) and `scripts/check-boundaries.test.ts` (11 tests). Each violation test asserts the exact `rule, file:line, message` lines. Before the script existed, the suite failed with `Cannot find module './check-boundaries.ts'`. Against a temporary stub that reports nothing, the 6 rule tests and the CLI violation test failed and the other 4 passed; the stub was then replaced.

- [x] **5. Boundary-check script.** Complete.
  Implement `scripts/check-boundaries.ts` with the TypeScript compiler API (AST, not regex) and the `check:boundaries` root script until Task 4 tests pass. Import the compiler API from the `typescript-classic` alias (Q-15), not from `typescript@7.0.2`. Document its limits in a short README, including that aliased function references such as `const now = Date.now; now()` are not detected.
  Serves: T-4, P-2, P-5, C-9, F-3. Verify: A-9, A-10, A-11.
  Done: `scripts/check-boundaries.ts`, `scripts/README.md` (limits) and the root script `check:boundaries` (`node scripts/check-boundaries.ts`). All 11 Task 4 tests pass. A-9, A-10 and A-11 passed (see `docs/KIRO_USAGE.md`).
  Root `pnpm test` (`pnpm -r --if-present test`) does not run `scripts/check-boundaries.test.ts`, because `pnpm -r` skips the workspace root. Resolved in Task 9: `pnpm test:scripts` runs it, and `pnpm check` includes that step. Still open: `scripts/` is not type-checked by any tsconfig.

- [x] **6. Clockspire shell.** Complete (2026-12-01).
  Vite, React and TypeScript app on port 5173 with a shell page, a smoke import from contracts and core, a smoke test under `happy-dom` (Q-16), and a README with the documented commands. The README build command is `pnpm --filter @entropy/clockspire build`, identical to A-4 (F-9).
  Serves: F-1 to F-9, A-2, A-4, A-6, A-12. Verify: run each README command exactly as written.
  Done: Vite 8.4.0, React 19.3.1, `@vitejs/plugin-react` 6.3.0, happy-dom 21.0.4, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, all approved by the owner on 2026-12-01 (Q-20). A-2, A-4, A-6, A-12 and A-13 passed (see `docs/KIRO_USAGE.md`).

- [x] **7. Gilded Abyss shell.** Complete (2026-12-01).
  Same as Task 6 on port 5174. Neither app references the other.
  Serves: F-1 to F-9, A-3, A-4, A-6, A-12. Verify: as Task 6.
  Done: same versions as Task 6. A-3, A-4, A-6, A-12 and A-13 passed.

- [x] **8. Independence proof.** Complete (2026-12-01).
  Run acceptance A-5 in temporary copies (one app removed each time) and A-2/A-3 with the other app stopped.
  Serves: F-2, F-3, A-5. Verify: recorded outputs.
  Done: A-5 passed twice, on the shells and again on the first vertical slices. A-2 and A-3 passed with the other app's port not listening.

- [x] **9. Root commands and full check.** Complete (2026-12-01).
  Confirm `pnpm typecheck`, `test`, `build` (recursive, `--if-present`), `check:boundaries` and `check` from the root, and record how the recursive build behaves with package-less `build` scripts (A-4). Run A-1 on a fresh clone.
  Serves: C-4, A-1, A-8. Verify: recorded exit codes.
  Done: A-8 passed. `check` runs `typecheck`, `check:boundaries`, `test` and the added `test:scripts` (`vitest run scripts`), so the boundary-check tests that `pnpm -r` skips are included. The recursive `pnpm build` built the two apps and skipped the three packages, which have no `build` script; exit 0. A-1 was first approximated with a frozen install in a copy of the working tree, because a fresh clone cannot contain uncommitted work. **A-1 passed** after the commit: in a fresh clone of `2c0af7f`, `pnpm install --frozen-lockfile` exited 0 and `git diff --exit-code pnpm-lock.yaml` exited 0.

- [x] **10. Evidence and handoff.** Complete (2026-12-01).
  Update `docs/KIRO_USAGE.md` (work log, specification status, verification table, libraries) with only what ran. Add `.kiro/steering/structure.md` if approved. Report unmet criteria and remaining risks.
  Serves: K-6, K-7, A-14. Verify: every claim in the log maps to a recorded command result.
  Done: `docs/KIRO_USAGE.md` updated. `structure.md` not added (not approved). A-1 passed after the commit. A-14 approved by the owner on 2026-12-01 after reviewing the log.

## Not in this spec

Event catalogue and engine behaviour (`temporal-engine`), persistence, features, gestures, Observatory, characters, audio, Playwright, hooks, agents, MCP, Powers, deployment.
