import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkBoundaries, formatViolation } from "./check-boundaries.ts";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptsDir, "..");
const scriptPath = path.join(scriptsDir, "check-boundaries.ts");
const fixture = (name: string): string => path.join(scriptsDir, "fixtures", "boundaries", name);
const report = (name: string): string[] => checkBoundaries(fixture(name)).map(formatViolation);

describe("check-boundaries: violations (Task 4, T-5, A-10)", () => {
  it("B1: an app imports another app, by every import form", () => {
    const via = 'apps/clockspire imports app apps/gilded-abyss via';
    expect(report("b1-app-imports-app")).toEqual([
      `B1, apps/clockspire/src/imports.ts:1, ${via} "@entropy/gilded-abyss"`,
      `B1, apps/clockspire/src/imports.ts:2, ${via} "@entropy/gilded-abyss/depth"`,
      `B1, apps/clockspire/src/imports.ts:3, ${via} "@entropy/gilded-abyss"`,
      `B1, apps/clockspire/src/imports.ts:4, ${via} "@entropy/gilded-abyss"`,
      `B1, apps/clockspire/src/imports.ts:5, ${via} "../../gilded-abyss/lib/relic.ts"`,
      'B1, apps/gilded-abyss/src/main.ts:1, apps/gilded-abyss imports app apps/clockspire via "@entropy/clockspire"',
    ]);
  });

  it("B2: a shared package imports an app or lists one in package.json", () => {
    expect(report("b2-package-refers-to-app")).toEqual([
      'B2, packages/entropy-core/src/index.ts:1, shared package packages/entropy-core imports app apps/clockspire via "@entropy/clockspire"',
      'B2, packages/entropy-core/src/index.ts:2, shared package packages/entropy-core imports app apps/gilded-abyss via "../../../apps/gilded-abyss/lib/x.ts"',
      'B2, packages/entropy-core/src/index.ts:3, shared package packages/entropy-core imports app apps/gilded-abyss via "@entropy/gilded-abyss"',
      'B2, packages/entropy-world/package.json:6, shared package packages/entropy-world lists app "@entropy/gilded-abyss" in dependencies',
      'B2, packages/entropy-world/package.json:9, shared package packages/entropy-world lists app "@entropy/clockspire" in devDependencies',
    ]);
  });

  it("B3: a pure package imports a UI or browser module; apps and zod are not flagged", () => {
    const core = "pure package packages/entropy-core imports UI/browser module";
    expect(report("b3-pure-imports-ui")).toEqual([
      'B3, packages/entropy-contracts/src/index.ts:1, pure package packages/entropy-contracts imports UI/browser module "react"',
      `B3, packages/entropy-core/src/ui.ts:1, ${core} "react"`,
      `B3, packages/entropy-core/src/ui.ts:2, ${core} "react-dom/client"`,
      `B3, packages/entropy-core/src/ui.ts:3, ${core} "dexie"`,
      `B3, packages/entropy-core/src/ui.ts:4, ${core} "three"`,
      `B3, packages/entropy-core/src/ui.ts:5, ${core} "@mediapipe/tasks-vision"`,
      `B3, packages/entropy-core/src/ui.ts:6, ${core} "three/examples/jsm/controls/OrbitControls.js"`,
      'B3, packages/entropy-world/src/index.ts:1, pure package packages/entropy-world imports UI/browser module "dexie"',
    ]);
  });

  it("B4: a pure package reads the clock or randomness; comments, strings, new Date(0) and apps are not flagged", () => {
    const core = "pure package packages/entropy-core";
    expect(report("b4-pure-reads-clock")).toEqual([
      "B4, packages/entropy-contracts/src/index.ts:1, pure package packages/entropy-contracts calls Date.now()",
      `B4, packages/entropy-core/src/clock.ts:1, ${core} calls Date.now()`,
      `B4, packages/entropy-core/src/clock.ts:2, ${core} constructs new Date() with no arguments`,
      `B4, packages/entropy-core/src/clock.ts:3, ${core} constructs new Date() with no arguments`,
      `B4, packages/entropy-core/src/clock.ts:4, ${core} calls Math.random()`,
      `B4, packages/entropy-core/src/clock.ts:5, ${core} calls performance.now()`,
      "B4, packages/entropy-world/tests/seed.ts:2, pure package packages/entropy-world calls Math.random()",
    ]);
  });

  it("B5: an import reaches into another package's src/; a package's own tests are not flagged", () => {
    expect(report("b5-deep-src-import")).toEqual([
      'B5, apps/clockspire/src/main.ts:1, apps/clockspire reaches into src/ of packages/entropy-core via "@entropy/core/src/index.ts"',
      'B5, apps/clockspire/src/main.ts:2, apps/clockspire reaches into src/ of packages/entropy-world via "../../../packages/entropy-world/src/index.ts"',
      'B5, packages/entropy-core/src/index.ts:1, packages/entropy-core reaches into src/ of packages/entropy-contracts via "@entropy/contracts/src/index.ts"',
      'B5, packages/entropy-world/src/index.ts:1, packages/entropy-world reaches into src/ of packages/entropy-core via "../../entropy-core/src/index.ts"',
    ]);
  });

  it("B6: a shared package lists a dependency against the section 2 direction or a UI/browser package", () => {
    expect(report("b6-disallowed-dependency")).toEqual([
      'B6, packages/entropy-contracts/package.json:4, packages/entropy-contracts may not depend on "@entropy/core" in dependencies (allowed internal: none)',
      'B6, packages/entropy-core/package.json:5, pure package packages/entropy-core may not list UI/browser package "react" in dependencies',
      'B6, packages/entropy-core/package.json:8, packages/entropy-core may not depend on "@entropy/world" in devDependencies (allowed internal: @entropy/contracts)',
      'B6, packages/entropy-world/package.json:8, pure package packages/entropy-world may not list UI/browser package "@mediapipe/tasks-vision" in peerDependencies',
    ]);
  });
});

describe("check-boundaries: clean case", () => {
  it("reports nothing for a fixture that follows every rule", () => {
    expect(report("clean")).toEqual([]);
  });
});

describe("check-boundaries: documented AST limits (scripts/README.md)", () => {
  it("does not detect aliasing, destructuring, computed access, Date() or computed specifiers", () => {
    // Every line in this fixture breaks B2 or B4 in intent. An empty result records the known limit;
    // if detection improves, this test must be updated deliberately together with the README.
    expect(report("limits-not-detected")).toEqual([]);
  });
});

// Each test starts a separate Node process; on a busy machine that alone can take several seconds.
describe("check-boundaries: command line", { timeout: 60_000 }, () => {
  const run = (root: string) =>
    spawnSync(process.execPath, [scriptPath, root], { encoding: "utf8" });

  it("exits 1 and prints one line per violation", () => {
    const result = run(fixture("b4-pure-reads-clock"));
    expect(result.status).toBe(1);
    const lines = result.stdout.trim().split(/\r?\n/);
    expect(lines).toEqual(report("b4-pure-reads-clock"));
  });

  it("exits 0 on the clean fixture", () => {
    const result = run(fixture("clean"));
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("check:boundaries: no violations");
  });

  it("exits 0 on this repository", () => {
    const result = run(repoRoot);
    expect(result.stdout.trim()).toBe("check:boundaries: no violations");
    expect(result.status).toBe(0);
  });
});
