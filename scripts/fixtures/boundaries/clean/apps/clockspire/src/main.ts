/// <reference path="../mock-modules.d.ts" />
import { WORLD_PACKAGE } from "@entropy/world";
import { CORE_PACKAGE } from "@entropy/core";
import React from "react";
import * as THREE from "three";
import { helper } from "./helper";

// Apps may read the clock and use UI packages; B3 and B4 apply to pure packages only.
export const startedAt = Date.now();
export const jitter = Math.random();
export const view = [WORLD_PACKAGE, CORE_PACKAGE, React, THREE, helper];
