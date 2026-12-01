import { CONTRACTS_PACKAGE } from "@entropy/contracts";
import { CORE_PACKAGE } from "@entropy/core";
import { local } from "./local.ts";

export const WORLD_PACKAGE = [CONTRACTS_PACKAGE, CORE_PACKAGE, local].join(":");
