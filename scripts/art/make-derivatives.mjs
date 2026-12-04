// Production art derivatives from the owner's canonical selection (2026-12-02).
//   node scripts/art/make-derivatives.mjs
// Reads originals from images/character-bible/references/ (never modified), crops and scales them
// with a headless Edge canvas (no new dependency), and writes WebP files into each app's assets.
// Prints a manifest (source, crop, output size, bytes, SHA-256) for ASSETS.md.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const refs = path.join(repo, 'images', 'character-bible', 'references');
const JOBS = [
  // [source, crop [x, y, w, h] or null for the whole image, output width, destination]
  ['50-nyxara-violet-archivist-book.png', [170, 40, 596, 880], 528, 'apps/clockspire/src/assets/characters/nyxara.webp'],
  ['10-tick-clockwork-raven.png', [100, 110, 900, 820], 450, 'apps/clockspire/src/assets/characters/tick.webp'],
  ['42-clockspire-clockwork-cathedral-panorama.png', null, 1920, 'apps/clockspire/src/assets/env/clockspire-panorama.webp'],
  ['42-clockspire-clockwork-cathedral-panorama.png', null, 960, 'apps/clockspire/src/assets/env/clockspire-panorama-960.webp'],
  ['15-morvex-collector.png', [112, 40, 800, 984], 400, 'apps/gilded-abyss/src/assets/characters/morvex.webp'],
  ['43-gilded-treasury-hall.png', null, 1920, 'apps/gilded-abyss/src/assets/env/gilded-treasury.webp'],
  ['43-gilded-treasury-hall.png', null, 960, 'apps/gilded-abyss/src/assets/env/gilded-treasury-960.webp'],
  ['37-celestial-observatory-grand-hall.png', null, 1600, 'apps/entropy-host/public/observatory.webp'],
];
const QUALITY = 0.82;
// Optional: a JSON file of jobs ([source, crop|null, width, destination][]) replaces the default list.
if (process.argv[2]) JOBS.splice(0, JOBS.length, ...JSON.parse(readFileSync(process.argv[2], 'utf8')));

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = path.join(repo, 'logs', `e2e-profile-art-${Date.now()}`);
mkdirSync(profile, { recursive: true });
setTimeout(() => { console.error('global timeout'); process.exit(2); }, 180_000);
const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=9337', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let info;
for (let i = 0; i < 100 && !info; i += 1) {
  try { info = await (await fetch('http://127.0.0.1:9337/json/version')).json(); } catch { await sleep(100); }
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== undefined) { pending.get(d.id)?.(d); pending.delete(d.id); } };
const send = (method, params = {}, sessionId) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); });
const manifest = [];
try {
  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  for (const [source, crop, width, dest] of JOBS) {
    const dataUrl = `data:image/png;base64,${readFileSync(path.join(refs, source)).toString('base64')}`;
    const expression = `new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const [x, y, w, h] = ${JSON.stringify(crop)} ?? [0, 0, img.naturalWidth, img.naturalHeight];
        const outW = Math.min(${width}, w);
        const outH = Math.round(h * outW / w);
        const canvas = document.createElement('canvas');
        canvas.width = outW; canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, x, y, w, h, 0, 0, outW, outH);
        resolve({ data: canvas.toDataURL('image/webp', ${QUALITY}), outW, outH, srcW: img.naturalWidth, srcH: img.naturalHeight, crop: [x, y, w, h] });
      };
      img.onerror = () => reject(new Error('decode failed'));
      img.src = ${JSON.stringify(dataUrl)};
    })`;
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    const value = response.result?.result?.value;
    if (!value?.data?.startsWith('data:image/webp')) throw new Error(`WebP encode failed for ${source}`);
    const bytes = Buffer.from(value.data.split(',')[1], 'base64');
    const out = path.join(repo, dest);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, bytes);
    manifest.push({ source, sourceSize: `${value.srcW}x${value.srcH}`, crop: value.crop, output: dest, outputSize: `${value.outW}x${value.outH}`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await send('Browser.close');
} finally {
  ws.close();
  child.kill();
  writeFileSync(path.join(repo, 'logs', 'art-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
  process.exit(0);
}
