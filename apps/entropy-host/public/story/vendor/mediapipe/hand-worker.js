// Runs hand tracking off the main thread, so loading the model and tracking never stutter the show.
/* global Vision */
importScripts('vision_bundle.js');
const HERE = self.location.href.replace(/[^/]*$/, '');
// The big runtime and model (23 MB) are not in the ENTROPY repository: `pnpm prepare:camera` puts one copy in
// Clockspire's /clockspire/mediapipe/, and the story uses that same copy. A folder of its own (the stand-alone
// presentation) still wins when it has the files.
const BASES = [HERE, new URL('/clockspire/mediapipe/', self.location.href).href];
let lm = null, busy = false;

async function load(base) {
  const files = await Vision.FilesetResolver.forVisionTasks(`${base}wasm`);
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: `${base}hand_landmarker.task`, delegate }, runningMode: 'VIDEO', numHands: 1 });
  try { return await Vision.HandLandmarker.createFromOptions(files, opts('GPU')); }
  catch { return await Vision.HandLandmarker.createFromOptions(files, opts('CPU')); }
}

async function init() {
  let last;
  for (const base of BASES) {
    // a cheap look first, so a missing folder costs one small request, not a failed model load
    const has = await fetch(`${base}hand_landmarker.task`, { method: 'HEAD' }).then((r) => r.ok, () => false);
    if (!has) continue;
    try { lm = await load(base); postMessage({ type: 'ready' }); return; } catch (err) { last = err; }
  }
  throw last || new Error('Hand model not found. Run "pnpm prepare:camera" once, then rebuild.');
}

onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') { try { await init(); } catch (err) { postMessage({ type: 'error', message: String(err) }); } return; }
  if (m.type === 'frame') {
    if (!lm || busy) { m.bitmap?.close(); postMessage({ type: 'result', l: null, skipped: true }); return; }
    busy = true;
    try { const r = lm.detectForVideo(m.bitmap, m.t); postMessage({ type: 'result', l: r.landmarks?.[0] || null }); }
    catch (err) { postMessage({ type: 'result', l: null }); }
    finally { m.bitmap.close(); busy = false; }
  }
};
