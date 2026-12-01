# Clockspire

Tasks and attention, one of the two ENTROPY apps. It runs on its own and never imports Gilded Abyss.

## Prerequisites

- Node 24.7.0 (see the root `.nvmrc`).
- pnpm 12.23.0 on PATH. Corepack cannot run pnpm 12, so install it with `npm install -g pnpm@12.23.0`.

## Commands

Run from the repository root.

```
pnpm install
pnpm --filter @entropy/clockspire dev        # http://localhost:5173
pnpm --filter @entropy/clockspire build
pnpm --filter @entropy/clockspire test
pnpm --filter @entropy/clockspire typecheck
```

The dev server uses port 5173 with `strictPort`, so it fails instead of moving to another port. The build writes `apps/clockspire/dist/`. Shared packages are consumed as TypeScript source and need no build.
