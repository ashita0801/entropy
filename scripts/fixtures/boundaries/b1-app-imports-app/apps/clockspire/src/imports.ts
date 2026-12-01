import { abyss } from "@entropy/gilded-abyss";
export { depth } from "@entropy/gilded-abyss/depth";
export const lazy = () => import("@entropy/gilded-abyss");
const legacy = require("@entropy/gilded-abyss");
import { relic } from "../../gilded-abyss/lib/relic.ts";
import { own } from "./own.ts";
import { CORE_PACKAGE } from "@entropy/core";
export const all = [abyss, legacy, relic, own, CORE_PACKAGE];
