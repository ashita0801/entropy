// Architecture-boundary check (design section 5, rules B1 to B6).
// Reads source through the TypeScript AST (typescript-classic = typescript@6.0.3, Q-15); no regular expressions on source.
// Runs directly under Node 24.7.0 type stripping: `node scripts/check-boundaries.ts [root]`.
// Known limits are listed in scripts/README.md and pinned by the "limits-not-detected" fixture.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-classic";

export type RuleId = "B1" | "B2" | "B3" | "B4" | "B5" | "B6";

export interface Violation {
  rule: RuleId;
  /** Path relative to the checked root, with forward slashes. */
  file: string;
  line: number;
  message: string;
}

interface Unit {
  kind: "app" | "package";
  /** For example `apps/clockspire` or `packages/entropy-core`. */
  dir: string;
  /** The `name` from the unit's package.json, if it has one. */
  name: string | undefined;
}

interface Target {
  unit: Unit;
  /** Path inside the target unit, for example `src/index.ts`; empty for the package root. */
  subpath: string;
}

/** Pure shared packages (Q-3): B3, B4 and the UI half of B6 apply to these. */
const PURE_PACKAGES: ReadonlySet<string> = new Set([
  "packages/entropy-contracts",
  "packages/entropy-core",
  "packages/entropy-world",
]);

/** Allowed internal dependencies per shared package (design section 2). */
const ALLOWED_INTERNAL: Readonly<Record<string, readonly string[]>> = {
  "packages/entropy-contracts": [],
  "packages/entropy-core": ["packages/entropy-contracts"],
  "packages/entropy-world": ["packages/entropy-core", "packages/entropy-contracts"],
  // Browser persistence boundary (approved 2026-12-02): not pure, so B3/B4 do not apply.
  "packages/entropy-persistence": ["packages/entropy-core", "packages/entropy-contracts"],
  // Shared React UI for both realms (2026-12-02): not pure, so B3/B4 do not apply.
  "packages/entropy-ui": ["packages/entropy-core", "packages/entropy-contracts", "packages/entropy-persistence"],
};

const UI_PACKAGES: readonly string[] = ["react", "react-dom", "dexie", "three"];
const UI_SCOPE = "@mediapipe/";
const DEPENDENCY_FIELDS: readonly string[] = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
];
const CLOCK_CALLS: readonly (readonly [string, string])[] = [
  ["Date", "now"],
  ["Math", "random"],
  ["performance", "now"],
];

function isUiModule(specifier: string): boolean {
  return (
    UI_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`)) ||
    specifier.startsWith(UI_SCOPE)
  );
}

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function listDirectories(absDir: string): string[] {
  if (!fs.existsSync(absDir)) return [];
  return fs
    .readdirSync(absDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function listSourceFiles(absDir: string): string[] {
  if (!fs.existsSync(absDir)) return [];
  const files: string[] = [];
  const entries = fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const abs = path.join(absDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") files.push(...listSourceFiles(abs));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      files.push(abs);
    }
  }
  return files;
}

function readUnits(root: string): Unit[] {
  const units: Unit[] = [];
  for (const [kind, parent] of [["app", "apps"], ["package", "packages"]] as const) {
    for (const name of listDirectories(path.join(root, parent))) {
      const dir = `${parent}/${name}`;
      const manifest = path.join(root, dir, "package.json");
      let packageName: string | undefined;
      if (fs.existsSync(manifest)) {
        const parsed: unknown = JSON.parse(fs.readFileSync(manifest, "utf8"));
        if (parsed && typeof parsed === "object" && typeof (parsed as { name?: unknown }).name === "string") {
          packageName = (parsed as { name: string }).name;
        }
      }
      units.push({ kind, dir, name: packageName });
    }
  }
  return units;
}

function unitOfPath(relToRoot: string, units: readonly Unit[]): Target | undefined {
  for (const unit of units) {
    if (relToRoot === unit.dir) return { unit, subpath: "" };
    if (relToRoot.startsWith(`${unit.dir}/`)) return { unit, subpath: relToRoot.slice(unit.dir.length + 1) };
  }
  return undefined;
}

function resolveTarget(specifier: string, fromAbs: string, root: string, units: readonly Unit[]): Target | undefined {
  if (specifier === "." || specifier === ".." || specifier.startsWith("./") || specifier.startsWith("../")) {
    const resolved = path.resolve(path.dirname(fromAbs), specifier);
    return unitOfPath(toPosix(path.relative(root, resolved)), units);
  }
  for (const unit of units) {
    if (unit.name === undefined) continue;
    if (specifier === unit.name) return { unit, subpath: "" };
    if (specifier.startsWith(`${unit.name}/`)) return { unit, subpath: specifier.slice(unit.name.length + 1) };
  }
  return undefined;
}

interface ModuleReference {
  specifier: string;
  node: ts.Node;
}

/** Static import/export-from, import-equals require, `import()`, `require()` and `import("x")` types with literal specifiers. */
function collectModuleReferences(sourceFile: ts.SourceFile): ModuleReference[] {
  const references: ModuleReference[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = node.moduleSpecifier;
      if (specifier && ts.isStringLiteral(specifier)) references.push({ specifier: specifier.text, node: specifier });
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const expression = node.moduleReference.expression;
      if (ts.isStringLiteral(expression)) references.push({ specifier: expression.text, node: expression });
    } else if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      const first = node.arguments[0];
      if ((isDynamicImport || isRequire) && first && ts.isStringLiteralLike(first)) {
        references.push({ specifier: first.text, node: first });
      }
    } else if (ts.isImportTypeNode(node)) {
      const argument = node.argument;
      if (ts.isLiteralTypeNode(argument) && ts.isStringLiteral(argument.literal)) {
        references.push({ specifier: argument.literal.text, node: argument.literal });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return references;
}

/** Returns a description of a forbidden clock or random read, or undefined. */
function describeClockRead(node: ts.Node): string | undefined {
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const target = node.expression.expression;
    const member = node.expression.name.text;
    if (ts.isIdentifier(target) && CLOCK_CALLS.some(([object, name]) => object === target.text && name === member)) {
      return `calls ${target.text}.${member}()`;
    }
  }
  if (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Date" &&
    (node.arguments === undefined || node.arguments.length === 0)
  ) {
    return "constructs new Date() with no arguments";
  }
  return undefined;
}

function lineOf(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function checkSourceFile(root: string, fileAbs: string, unit: Unit, units: readonly Unit[], out: Violation[]): void {
  const file = toPosix(path.relative(root, fileAbs));
  const kind = fileAbs.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(fileAbs, fs.readFileSync(fileAbs, "utf8"), ts.ScriptTarget.Latest, true, kind);
  const pure = PURE_PACKAGES.has(unit.dir);

  for (const { specifier, node } of collectModuleReferences(sourceFile)) {
    const line = lineOf(sourceFile, node);
    const via = `via "${specifier}"`;
    const target = resolveTarget(specifier, fileAbs, root, units);
    const other = target !== undefined && target.unit.dir !== unit.dir ? target : undefined;

    if (other && unit.kind === "app" && other.unit.kind === "app") {
      out.push({ rule: "B1", file, line, message: `${unit.dir} imports app ${other.unit.dir} ${via}` });
    }
    if (other && unit.kind === "package" && other.unit.kind === "app") {
      out.push({ rule: "B2", file, line, message: `shared package ${unit.dir} imports app ${other.unit.dir} ${via}` });
    }
    if (pure && isUiModule(specifier)) {
      out.push({ rule: "B3", file, line, message: `pure package ${unit.dir} imports UI/browser module "${specifier}"` });
    }
    if (other && (other.subpath === "src" || other.subpath.startsWith("src/"))) {
      out.push({ rule: "B5", file, line, message: `${unit.dir} reaches into src/ of ${other.unit.dir} ${via}` });
    }
  }

  if (pure) {
    const visit = (node: ts.Node): void => {
      const description = describeClockRead(node);
      if (description) {
        out.push({ rule: "B4", file, line: lineOf(sourceFile, node), message: `pure package ${unit.dir} ${description}` });
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
}

/** B2 and B6 for a shared package's package.json, parsed with the TypeScript JSON parser for line numbers. */
function checkManifest(root: string, unit: Unit, units: readonly Unit[], out: Violation[]): void {
  const manifestAbs = path.join(root, unit.dir, "package.json");
  if (!fs.existsSync(manifestAbs)) return;
  const file = `${unit.dir}/package.json`;
  const json = ts.parseJsonText(manifestAbs, fs.readFileSync(manifestAbs, "utf8"));
  const top = json.statements[0]?.expression;
  if (!top || !ts.isObjectLiteralExpression(top)) return;
  const allowed = ALLOWED_INTERNAL[unit.dir];
  const nameOf = (dir: string): string => units.find((u) => u.dir === dir)?.name ?? dir;

  for (const field of top.properties) {
    if (!ts.isPropertyAssignment(field) || !ts.isStringLiteral(field.name)) continue;
    const fieldName = field.name.text;
    if (!DEPENDENCY_FIELDS.includes(fieldName) || !ts.isObjectLiteralExpression(field.initializer)) continue;

    for (const entry of field.initializer.properties) {
      if (!ts.isPropertyAssignment(entry) || !ts.isStringLiteral(entry.name)) continue;
      const dependency = entry.name.text;
      const line = lineOf(json, entry.name);
      const target = units.find((u) => u.name === dependency);

      if (target?.kind === "app") {
        out.push({ rule: "B2", file, line, message: `shared package ${unit.dir} lists app "${dependency}" in ${fieldName}` });
      } else if (target?.kind === "package" && target.dir !== unit.dir && allowed && !allowed.includes(target.dir)) {
        const allowedNames = allowed.length === 0 ? "none" : allowed.map(nameOf).join(", ");
        out.push({
          rule: "B6",
          file,
          line,
          message: `${unit.dir} may not depend on "${dependency}" in ${fieldName} (allowed internal: ${allowedNames})`,
        });
      } else if (PURE_PACKAGES.has(unit.dir) && isUiModule(dependency)) {
        out.push({
          rule: "B6",
          file,
          line,
          message: `pure package ${unit.dir} may not list UI/browser package "${dependency}" in ${fieldName}`,
        });
      }
    }
  }
}

/** Checks the repository (or fixture) rooted at `root`. Results are sorted by file, line and rule. */
export function checkBoundaries(root: string): Violation[] {
  const absRoot = path.resolve(root);
  const units = readUnits(absRoot);
  const violations: Violation[] = [];

  for (const unit of units) {
    const scanned = unit.kind === "app" ? ["src"] : ["src", "tests"];
    for (const sub of scanned) {
      for (const fileAbs of listSourceFiles(path.join(absRoot, unit.dir, sub))) {
        checkSourceFile(absRoot, fileAbs, unit, units, violations);
      }
    }
    if (unit.kind === "package") checkManifest(absRoot, unit, units, violations);
  }

  return violations.sort(
    (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0)),
  );
}

export function formatViolation(violation: Violation): string {
  return `${violation.rule}, ${violation.file}:${violation.line}, ${violation.message}`;
}

function main(args: readonly string[]): number {
  const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const violations = checkBoundaries(args[0] ?? defaultRoot);
  if (violations.length === 0) {
    console.log("check:boundaries: no violations");
    return 0;
  }
  for (const violation of violations) console.log(formatViolation(violation));
  console.error(`check:boundaries: ${violations.length} violation(s)`);
  return 1;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]).toLowerCase() : "";
if (invokedPath === path.resolve(fileURLToPath(import.meta.url)).toLowerCase()) {
  process.exitCode = main(process.argv.slice(2));
}
