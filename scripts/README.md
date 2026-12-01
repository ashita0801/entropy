# scripts

## `hook-core-tests.ts`

Run by the Kiro hook `.kiro/hooks/core-tests-on-save.json` after a `.ts` file under `packages/entropy-core/src/` is saved. It runs `npm --prefix packages/entropy-core run test` and writes the times, command, exit code and full output to `logs/core-tests-on-save.log` (ignored by Git), because Kiro does not show a `PostFileSave` command's output in chat. It exits with the test run's exit code. Run it by hand with `node scripts/hook-core-tests.ts`.

## `check-boundaries.ts`

Architecture-boundary check for rules B1 to B6 (design section 5 of `.kiro/specs/application-foundation/design.md`).

```
pnpm check:boundaries                          # checks this repository
node scripts/check-boundaries.ts <root>        # checks another root, such as a fixture
pnpm exec vitest run scripts/check-boundaries.test.ts
```

It prints one line per violation (`rule, file:line, message`) and exits 1 if there are any. Otherwise it prints `check:boundaries: no violations` and exits 0.

It parses source with the classic TypeScript compiler API, imported from the dev-dependency alias `typescript-classic` (`typescript@6.0.3`, Q-15), because `typescript@7.0.2` has no classic API. It does not run regular expressions over source text. It runs under Node 24.7.0 type stripping with no loader.

### What it reads

- `*.ts` and `*.tsx` under `apps/*/src`, `packages/*/src` and `packages/*/tests` (skipping `node_modules`).
- `package.json` of each `apps/*` and `packages/*` folder. App manifests are read only for their `name`. Shared package manifests are also checked for B2 and B6 in `dependencies`, `devDependencies`, `peerDependencies` and `optionalDependencies`.
- Module references: `import` and `export ... from` declarations (including `import type`), `import x = require("...")`, `import("...")`, `require("...")` and `import("...")` types, when the specifier is a string literal.

Pure packages are `packages/entropy-contracts`, `packages/entropy-core` and `packages/entropy-world` (Q-3). B3, B4 and the UI half of B6 apply only to them, including their `tests/`.

### Known limits

These are not detected. The fixture `fixtures/boundaries/limits-not-detected/` pins each one, so a change in behaviour shows up as a test failure.

- Aliased or destructured references: `const now = Date.now; now()` and `const { random } = Math; random()`.
- Access through `globalThis`: `globalThis["Date"].now()` and `globalThis.Date.now()`.
- Computed member access: `Date["now"]()`.
- `Date()` called without `new`, which also reads the clock. B4 lists only `Date.now()`, `new Date()` with no arguments, `Math.random()` and `performance.now()`.
- Computed module specifiers: `import(spec)` with a variable, and `require("@entropy/" + "clockspire")`.

Other behaviour to be aware of:

- Matching is by name, not by symbol. A local variable named `Date`, `Math` or `performance` that shadows the global is still flagged.
- Bare specifiers are matched against the `name` in each `apps/*` and `packages/*` manifest. A folder without a `package.json` can only be reached through relative paths.
- B1 checks source only. An app listing another app in its `package.json` is not flagged.
- "DOM-only module" in B3 is not defined beyond the listed packages (`react`, `react-dom`, `dexie`, `three`, `@mediapipe/*`, and their subpaths), so nothing else is flagged.

The TypeScript `lib: ["ES2022"]`, `types: []` restriction in the pure packages (P-8) is the second layer for DOM globals such as `document`.

### Fixtures

`fixtures/boundaries/<case>/` are small repository roots with intentional violations. No tsconfig includes them, so they are never type-checked. The boundary check of the real repository does not scan them, because they are outside `apps/` and `packages/`. File names avoid `.test.` so a root Vitest run does not collect them.
