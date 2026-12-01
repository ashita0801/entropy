// Date.now() and Math.random() in a comment must not trigger B4.
import { CONTRACTS_PACKAGE } from "@entropy/contracts";

export const note = "performance.now() in a string is not a call";
export const epoch = new Date(0);
export const fixed = new Date("2026-01-01T00:00:00Z");
export const rounded = Math.floor(1.5);
export const CORE_PACKAGE = `${CONTRACTS_PACKAGE}:core`;
