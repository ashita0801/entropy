// Packages the local MediaPipe hand-tracking assets for the camera feasibility spike.
// Run once while online: `node apps/clockspire/scripts/prepare-mediapipe.mjs`.
// - Copies the WebAssembly runtime from node_modules/@mediapipe/tasks-vision/wasm.
// - Downloads the HandLandmarker model ONCE at development time (never at runtime) from the
//   official, versioned MediaPipe model URL, and records its size and SHA-256.
// Output: apps/clockspire/public/mediapipe/ (git-ignored; ~30 MB). The app then serves every
// camera asset from its own origin, so runtime needs no network.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = path.join(app, 'node_modules', '@mediapipe', 'tasks-vision');
const out = path.join(app, 'public', 'mediapipe');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

mkdirSync(path.join(out, 'wasm'), { recursive: true });
const version = JSON.parse(readFileSync(path.join(pkg, 'package.json'), 'utf8')).version;
const files = [];
for (const name of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  const target = path.join(out, 'wasm', name);
  copyFileSync(path.join(pkg, 'wasm', name), target);
  files.push({ file: `wasm/${name}`, source: `@mediapipe/tasks-vision@${version}`, sha256: sha256(target) });
}

const model = path.join(out, 'hand_landmarker.task');
if (!existsSync(model)) {
  const response = await fetch(MODEL_URL);
  if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`);
  writeFileSync(model, Buffer.from(await response.arrayBuffer()));
}
files.push({ file: 'hand_landmarker.task', source: MODEL_URL, license: 'Apache-2.0 (MediaPipe model card)', sha256: sha256(model), bytes: readFileSync(model).length });

// Apache-2.0 asks that the licence travel with redistributed copies: ship its text and the attribution notice too.
const notices = new URL('../../entropy-host/public/story/vendor/mediapipe/', import.meta.url);
for (const name of ['LICENSE', 'NOTICE']) copyFileSync(new URL(name, notices), path.join(out, name));

writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ preparedAt: new Date().toISOString(), files }, null, 2));
console.log(JSON.stringify(files, null, 2));
