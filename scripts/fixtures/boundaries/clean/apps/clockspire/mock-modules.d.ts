// Fixture-only type stubs. The fixture has no node_modules, so these let the editor resolve
// the modules that src/main.ts imports. They sit outside src/, so the boundary check never reads them.
declare module "@entropy/world" {
  export const WORLD_PACKAGE: string;
}

declare module "@entropy/core" {
  export const CORE_PACKAGE: string;
}

declare module "react" {
  const React: { readonly version: string };
  export default React;
}

declare module "three" {
  export const REVISION: string;
}
