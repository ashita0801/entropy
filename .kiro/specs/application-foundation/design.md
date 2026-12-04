# Application Foundation: Design

**Status:** DRAFT, drafted by Kiro and revised with the owner's decisions Q-1 to Q-18 (traced in `requirements.md` section 9). Implemented: Tasks 1 to 10 in `tasks.md` are done and committed in `2c0af7f`. Task 1 evidence is in `docs/KIRO_USAGE.md`. Requirement IDs refer to `requirements.md`.

## 1. Proposed directory tree

Files marked `(new)` do not exist yet. Existing empty folders are kept.

```
entropy/
  .kiro/
    steering/kiro-first-engineering.md      (exists)
    specs/
      application-foundation/               (this spec)
      temporal-engine/                      (later; replaces empty 01-turning-engine, Q-8)
  apps/
    clockspire/                             (@entropy/clockspire)
      README.md                             (new)  documented commands (F-4)
      index.html  vite.config.ts  tsconfig.json  package.json   (new)
      src/main.tsx  src/App.tsx             (new)  shell + shared-package smoke import
      src/App.test.tsx                      (new)  smoke test
    gilded-abyss/                           (@entropy/gilded-abyss) same shape
  packages/
    entropy-contracts/                      package.json, tsconfig.json, src/index.ts, tests/   (new files)
    entropy-core/                           package.json, tsconfig.json, src/index.ts, tests/   (new files)
    entropy-world/                          (new package) same shape
    entropy-ui/                             (empty placeholder left alone; not a package; Q-4)
  scripts/
    check-boundaries.ts                     (new)  architecture check (T-4)
    check-boundaries.test.ts                (new)  (T-5)
    fixtures/boundaries/...                 (new)  intentionally violating samples
  docs/                                     (exists)  adr/ added on approval (K-8)
  package.json  pnpm-workspace.yaml  tsconfig.base.json  pnpm-lock.yaml   (exist; package.json and tsconfig.base.json edited)
```

Fixture files must be excluded from the typecheck and from the boundary check's own scan of real packages.

## 2. Dependency direction

```
apps/clockspire     --\
                       >--> entropy-world --> entropy-core --> entropy-contracts
apps/gilded-abyss   --/          |                                  ^
                                 +----------------------------------+
(apps -> any shared package. shared -> apps: forbidden. app -> app: forbidden.)
```

An app may also depend directly on `entropy-core` and `entropy-contracts`. Smoke imports (F-5) use only `entropy-contracts` and `entropy-core` values, for example a version constant. They define no event, command or policy type; those belong to the `temporal-engine` spec.

## 3. TypeScript conventions

- `tsconfig.base.json` keeps its current options and adds the C-2 flags. It does not set `lib` or `types`, because apps need DOM.
- `entropy-core`, `entropy-contracts` and `entropy-world` each set `lib: ["ES2022"]` and `types: []` in their `tsconfig.json` (P-8, P-7). None of them uses DOM types.
- Apps set `lib: ["ES2022", "DOM", "DOM.Iterable"]` and `jsx: "react-jsx"`.
- Each package has `"type": "module"`, an `exports` map with one entry, and `"sideEffects": false`.
- Test files sit in `tests/` for packages and next to the source for apps.
- Type checking is `tsc --noEmit` per package. In the Task 1 temporary project, `tsc` 7.0.2 passed with these settings and rejected a DOM reference under `lib: ["ES2022"]`, `types: []`. TypeScript 7.0.2 has no classic compiler API, so the boundary check uses the `typescript-classic` alias (Q-15, section 5). Repository type checks have not been run.

## 4. Package script expectations

Every package and app defines the same script names so root commands can fan out.

| Script | Packages | Apps |
|---|---|---|
| `typecheck` | `tsc --noEmit` | `tsc --noEmit` |
| `test` | `vitest run` | `vitest run` |
| `dev` | none | `vite` |
| `build` | none (source consumed directly, Q-5) | `vite build` |

Root scripts. Task 2 added `typecheck`, `test` and `build`; Task 5 added `check:boundaries`; Task 9 added `check` and `test:scripts`.

| Script | Behaviour |
|---|---|
| `typecheck` | `pnpm -r --if-present typecheck` (added in Task 2) |
| `test` | `pnpm -r --if-present test` (added in Task 2) |
| `build` | `pnpm -r --if-present build` (added in Task 2). In the Task 1 temporary workspace, `pnpm -r build` exited 0 even though one package had no `build` script, but `pnpm --filter <package-without-build> build` failed unless `--if-present` was given. `--if-present` is kept as a safeguard. Behaviour in this repository is unverified until Task 9. |
| `check:boundaries` | `node scripts/check-boundaries.ts` (added in Task 5) |
| `test:scripts` | `vitest run scripts` (added in Task 9): the boundary-check tests, which `pnpm -r` skips because they live at the workspace root |
| `check` | `typecheck`, `check:boundaries`, `test`, `test:scripts` in that order (added in Task 9) |

Documented per-app commands (README of each app):

```
pnpm install
pnpm --filter @entropy/clockspire dev        # http://localhost:5173
pnpm --filter @entropy/clockspire build      # identical to acceptance A-4 (F-9); no "..." suffix, shared packages need no build
pnpm --filter @entropy/clockspire test
pnpm --filter @entropy/clockspire typecheck
```

Gilded Abyss uses `@entropy/gilded-abyss` and port 5174.

Dependency rules: internal packages use `workspace:*`; apps list the shared packages they use; shared packages list no app. Runtime dependencies stay minimal: React and React DOM in apps, `zod` in `entropy-contracts` (Q-6; moved there on 2026-12-01, Q-19 revised). The `typescript-classic` alias is a root dev dependency, used only by the boundary script (Q-15). Dev tools live at the root, except tools needed to build one app (Vite, the React plugin), which live in that app.

## 5. Architecture-boundary check

Proposed command: `pnpm check:boundaries`. The script parses source with the TypeScript compiler API (Q-7); it does not use regular expressions on source text. The script runs directly under Node 24.7.0 native type stripping, with no loader (Task 1). `typescript@7.0.2` has no classic compiler API, so the script imports `typescript-classic`, a dev-dependency alias for `typescript@6.0.3` (Q-15). The alias is used only by this script.

Inputs: every `*.ts`, `*.tsx` file under `apps/*/src`, `packages/*/src` and `packages/*/tests`, plus every `package.json`.

| Rule | Check | Applies to |
|---|---|---|
| B1 | AST import or export-from declaration, `import()` call or `require()` call whose specifier or resolved path points into another app | `apps/A` |
| B2 | Same node kinds, or a `package.json` dependency, referring to an app | `packages/*` |
| B3 | Import of `react`, `react-dom`, `dexie`, `three`, `@mediapipe/*`, or a DOM-only module | core, contracts, world (pure, Q-3) |
| B4 | AST call or `new` expression: `Date.now()`, `new Date()` with no arguments, `Math.random()`, `performance.now()` | core, contracts, world |
| B5 | Import path reaches into another package's `src/` | everything |
| B6 | A shared package lists a dependency not allowed by section 2 | `packages/*` |

Output: one line per violation (`rule, file:line, message`), exit code 1 if any, 0 otherwise. Because the check reads the AST, comments and string literals that mention `Date.now()` do not trigger B4. Known limits, to be stated in the script's README and covered by fixtures where feasible: aliasing (`const n = Date.now; n()`), `globalThis["Date"]`, and computed specifiers can evade it. The TypeScript `lib` restriction (P-8) is the second layer for DOM globals.

## 6. Test setup

- Vitest 5.1.2 is installed at the root and runs per project: `vitest run` in each package (no config file) and in each app (configured through its `vite.config.ts`). The root `test:scripts` script runs the boundary-check tests.
- Environment: `node` for packages; `happy-dom` 21.0.4 for the apps (owner decision Q-16), set in each app's `vite.config.ts`.
- Smoke tests: each package asserts its public entry exports the expected constant; each app renders its shell and finds the marker text.
- `fast-check`: D-05 is resolved by the Task 1 probe (fast-check 4.11.0 worked with Vitest 5.1.2 in a temporary project, Q-12). No repository property test is added in the foundation (T-3).

## 7. `.kiro` and evidence design

- This spec stays in `.kiro/specs/application-foundation/`.
- A later `temporal-engine` spec reads Handbook sections 4 to 12 and turns them into requirements. Open decisions D-01 to D-04 are asked there, not here.
- After approval, Kiro proposes `.kiro/steering/structure.md` (this tree and the import rules) so future sessions load it automatically. Not created now (K-3).
- Evidence flow per task: run the command, paste the exit code and a short output excerpt into `docs/KIRO_USAGE.md` with the date, then tick the task in `tasks.md`.

## 8. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Declared versions may behave differently in the real repository than in the Task 1 temporary project, which tested them together but with no ENTROPY code. | Install or typecheck failures appear in Tasks 2 to 3 | Run the checks in the repository as each task lands; the owner approves any version change (Q-14) |
| pnpm 12.23.0 is installed globally, and the owner added the npm global bin directory to the user PATH (Q-18). A fresh-shell check then printed `12.23.0` (exit 0). Corepack still cannot run pnpm 12 (`pnpm.cjs` versus `pnpm.mjs`). | A machine without that PATH entry, or a shell started before the change, will not find `pnpm`. Corepack is not a fallback. | The PATH entry is the owner's machine setting, not repository configuration. Documented in both app READMEs' prerequisites (Tasks 6, 7); A-13 passed on 2026-12-01 |
| `pnpm-lock.yaml` will change when the `typescript-classic` alias and later dependencies are added. A copy of the current lockfile passed `--frozen-lockfile` in Task 1 (temp folder). | `--frozen-lockfile` fails after dependency edits if the lockfile is not regenerated | Regenerate the lockfile in the same task that edits dependencies and show the diff to the owner |
| The AST boundary check cannot catch aliased function references such as `const now = Date.now; now()`, or computed access. It also relies on a second TypeScript copy (`typescript-classic`, 6.0.3), because 7.0.2 has no classic compiler API (Q-15). | Violations slip through; two TypeScript versions in the tree | Fixtures that document the known limits; the TS `lib` restriction as a second layer; the alias is used only by the boundary script |
| The 14-file baseline was approved by the owner at staged-diff SHA-256 `A7B3D512...E04176`, committed as `56ec6d8` and pushed with follow-up `14d9f2a`. Later edits are separate commits. | Evidence records drifting from the committed state | Record each later change as its own small commit that the owner reviews. No implementation change was bundled into the baseline. |
| Windows shell (`cmd`) path and script differences. | Scripts work in CI but not locally | Use Node scripts, not shell one-liners; run all acceptance steps on this machine |
| Recursive root `build` may fail where packages have no `build` script. | `pnpm build` red despite working apps | Use `--if-present`; confirm in the repository in Task 9 |
