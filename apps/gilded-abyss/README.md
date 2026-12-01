# Gilded Abyss

Budgets and recurring expenses, one of the two ENTROPY apps. It runs on its own and never imports Clockspire.

## Prerequisites

- Node 24.7.0 (see the root `.nvmrc`).
- pnpm 12.23.0 on PATH. Corepack cannot run pnpm 12, so install it with `npm install -g pnpm@12.23.0`.

## Commands

Run from the repository root.

```
pnpm install
pnpm --filter @entropy/gilded-abyss dev      # http://localhost:5174
pnpm --filter @entropy/gilded-abyss build
pnpm --filter @entropy/gilded-abyss test
pnpm --filter @entropy/gilded-abyss typecheck
```

The dev server uses port 5174 with `strictPort`, so it fails instead of moving to another port. The build writes `apps/gilded-abyss/dist/`. Shared packages are consumed as TypeScript source and need no build.
