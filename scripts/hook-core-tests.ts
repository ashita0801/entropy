// Run by the Kiro hook .kiro/hooks/core-tests-on-save.json after a file under packages/entropy-core/src is saved.
// Kiro does not show a PostFileSave command's output in chat, so this runs the @entropy/core test script and
// writes the full output to logs/core-tests-on-save.log (ignored by Git via the `logs` and `*.log` entries).
// It uses npm, which is on Kiro's PATH, rather than pnpm or Corepack. Exit code: the test run's own.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logFile = path.join(root, 'logs', 'core-tests-on-save.log');
const command = 'npm --prefix packages/entropy-core run test';

const startedAt = new Date();
const result = spawnSync(command, {
  cwd: root,
  shell: true,
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
});
const exitCode = result.status ?? 1;

const lines = [
  `Hook: Run core tests on save`,
  `Started: ${startedAt.toISOString()}`,
  `Finished: ${new Date().toISOString()}`,
  `Command: ${command}`,
  `Exit code: ${exitCode}${result.error ? ` (${result.error.message})` : ''}`,
  '',
  result.stdout ?? '',
  result.stderr ?? '',
];
mkdirSync(path.dirname(logFile), { recursive: true });
writeFileSync(logFile, lines.join('\n'));
process.exitCode = exitCode;
