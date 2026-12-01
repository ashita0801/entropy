// Every line below breaks a rule, but the AST check does NOT detect it.
// These are documented limits (scripts/README.md), not supported patterns.
const now = Date.now;
export const aliased = now();
const { random } = Math;
export const destructured = random();
export const viaGlobalIndex = globalThis["Date"].now();
export const viaGlobalDot = globalThis.Date.now();
export const computedMember = Date["now"]();
export const calledAsFunction = Date();
const spec = "@entropy/clockspire";
export const computedImport = () => import(spec);
export const concatenatedRequire = require("@entropy/" + "clockspire");
