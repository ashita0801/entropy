# Kiro Capabilities: Tasks

Requirement IDs refer to `requirements.md`. The owner approved the direction on 2026-12-01. Evidence for each item is in `docs/KIRO_USAGE.md` ("Hooks and other Kiro capabilities"), with configured, used and verified recorded separately.

- [x] **C-1. Hook** (KC-1). `.kiro/hooks/core-tests-on-save.json` (`PostFileSave`), command `node scripts/hook-core-tests.ts` (npm test script, output to `logs/core-tests-on-save.log`). Verified on 2026-12-01: an agent edit at 22:47:04 gave `Tests 61 passed (61)` (old format, npm command); an agent edit at 23:38:24.9 with the current format ran the tests in the same session (cache `lastRun` 23:38:26.9, all files passed). The log-writing version ran as a hook at 18:30:42 UTC on 2026-12-01 (log: exit code 0, `Tests 61 passed (61)`). See `docs/KIRO_USAGE.md`, "Hook verification results" (KCA-1).
- [x] **C-2. Context7 lookup** (KC-2). Configured in `.kiro/settings/mcp.json`; two lookups made; the TypeScript `types` lookup informed the `@types/node` fix (KCA-2).
- [x] **C-3. Skill** (KC-3). `temporal-invariant-check` loaded and applied to the core engine; its two findings were fixed and `pnpm check` passed (KCA-3).
- [x] **C-4. Sentinel** (KC-4). `.kiro/agents/sentinel.md`, read-only, Skill attached through `resources`; run on the E-13 change; one finding acted on, one accepted (KCA-4).
- [x] **C-5. Power evaluation** (KC-5). Postman is the only installed Power; not applicable (no HTTP API); not used (KCA-5).
- [x] **C-6. Evidence and no runtime coupling** (KC-6, KC-7). Evidence recorded for C-1 to C-5 and steering; `pnpm check` exit 0, and no app or package manifest changed for a capability (KCA-6, KCA-7).
