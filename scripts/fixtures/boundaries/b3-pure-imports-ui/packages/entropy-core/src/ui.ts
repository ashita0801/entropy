import React from "react";
import { createRoot } from "react-dom/client";
import Dexie from "dexie";
import * as THREE from "three";
import { HandLandmarker } from "@mediapipe/tasks-vision";
export const loadControls = () => import("three/examples/jsm/controls/OrbitControls.js");
import { z } from "zod";
export const all = [React, createRoot, Dexie, THREE, HandLandmarker, z];
