// A package's own tests may import its own src/; B5 is about other packages.
import { CORE_PACKAGE } from "../src/index.ts";

export const expected = CORE_PACKAGE;
