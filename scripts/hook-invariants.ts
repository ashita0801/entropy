// Run by the Kiro hook .kiro/hooks/invariants-on-save.json after a .ts file under
// packages/entropy-core/src or packages/entropy-core/tests is saved. Runs the I1 to I7 invariant
// properties (docs/INVARIANTS.md) with a small run count so it finishes quickly, and writes the
// output to logs/invariants-on-save.log (ignored by Git). Uses node directly: pnpm is not on Kiro's
// PATH. Exit code: the test run's own.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logFile = path.join(root, 'logs', 'invariants-on-save.log');
const vitest = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');
const runs = '25';
const args = [vitest, 'run', 'tests/invariants.test.ts', '--reporter=verbose'];

const startedAt = new Date();
const result = spawnSync(process.execPath, args, {
  cwd: path.join(root, 'packages', 'entropy-core'),
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', INVARIANT_RUNS: runs },
});
const exitCode = result.status ?? 1;

const lines = [
  'Hook: Run engine invariants on save',
  `Started: ${startedAt.toISOString()}`,
  `Finished: ${new Date().toISOString()}`,
  `Command: node vitest run tests/invariants.test.ts (packages/entropy-core, INVARIANT_RUNS=${runs})`,
  `Exit code: ${exitCode}${result.error ? ` (${result.error.message})` : ''}`,
  '',
  result.stdout ?? '',
  result.stderr ?? '',
];
mkdirSync(path.dirname(logFile), { recursive: true });
writeFileSync(logFile, lines.join('\n'));
process.exitCode = exitCode;
