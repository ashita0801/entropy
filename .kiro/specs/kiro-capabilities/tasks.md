# Kiro Capabilities: Tasks

Requirement IDs refer to `requirements.md`. The owner approved the direction on 2026-12-01. Evidence for each item is in `docs/KIRO_USAGE.md` ("Hooks and other Kiro capabilities"), with configured, used and verified recorded separately.

- [ ] **C-1. Hook** (KC-1). Configured: `.kiro/hooks/core-tests-on-save.json` (`PostFileSave`, `pnpm --filter @entropy/core test`). **Not triggered:** three real saves under `packages/entropy-core/src/` (2026-12-01) produced no observable hook output; hooks load at session start. Remaining: save a core source file in a new session and record the output (KCA-1).
- [x] **C-2. Context7 lookup** (KC-2). Configured in `.kiro/settings/mcp.json`; two lookups made; the TypeScript `types` lookup informed the `@types/node` fix (KCA-2).
- [x] **C-3. Skill** (KC-3). `temporal-invariant-check` loaded and applied to the core engine; its two findings were fixed and `pnpm check` passed (KCA-3).
- [x] **C-4. Sentinel** (KC-4). `.kiro/agents/sentinel.md`, read-only, Skill attached through `resources`; run on the E-13 change; one finding acted on, one accepted (KCA-4).
- [x] **C-5. Power evaluation** (KC-5). Postman is the only installed Power; not applicable (no HTTP API); not used (KCA-5).
- [ ] **C-6. Evidence and no runtime coupling** (KC-6, KC-7). Evidence recorded for C-2 to C-5 and steering; `pnpm check` exit 0 and no app or package manifest changed for a capability. Closes when C-1 is verified (KCA-6, KCA-7).
