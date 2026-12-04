// Run by the Kiro hook .kiro/hooks/boundaries-on-save.json after a source file under packages/ or
// apps/ is saved. Runs the boundary check (rules B1 to B6, scripts/check-boundaries.ts) and writes
// the result to logs/boundaries-on-save.log (ignored by Git). Uses node directly: pnpm is not on
// Kiro's PATH. Exit code: the check's own (1 when a boundary is broken).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logFile = path.join(root, 'logs', 'boundaries-on-save.log');
const startedAt = new Date();
const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'check-boundaries.ts')], { cwd: root, encoding: 'utf8' });
const exitCode = result.status ?? 1;
mkdirSync(path.dirname(logFile), { recursive: true });
writeFileSync(
  logFile,
  [
    'Hook: Check package boundaries on save',
    `Started: ${startedAt.toISOString()}`,
    `Finished: ${new Date().toISOString()}`,
    'Command: node scripts/check-boundaries.ts',
    `Exit code: ${exitCode}${result.error ? ` (${result.error.message})` : ''}`,
    '',
    result.stdout ?? '',
    result.stderr ?? '',
  ].join('\n'),
);
process.exitCode = exitCode;
