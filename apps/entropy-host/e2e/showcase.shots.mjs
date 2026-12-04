// Screenshots of the main demo (Load Demo) in Clockspire and Gilded Abyss, headless Edge.
//   node apps/entropy-host/e2e/showcase.shots.mjs [outDir]   (host at ENTROPY_HOST, default http://127.0.0.1:4173)
// Fresh browser profile, so the world starts empty and Load Demo seeds the showcase. Writes a top-of-page
// and a full-page PNG per app, plus a JSON summary of what each page showed. Performs no demo action.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const outDir = process.argv[2] ?? path.join(repo, 'logs', 'screens');
mkdirSync(outDir, { recursive: true });
const HOST = process.env.ENTROPY_HOST ?? 'http://127.0.0.1:4173';
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = path.join(repo, 'logs', `e2e-profile-showcase-${Date.now()}`);
mkdirSync(profile, { recursive: true });
setTimeout(() => process.exit(2), 180_000);
const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=9339', `--user-data-dir=${profile}`, '--no-first-run', '--enable-automation', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let info;
for (let i = 0; i < 100 && !info; i += 1) {
  try { info = await (await fetch('http://127.0.0.1:9339/json/version')).json(); } catch { await sleep(100); }
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== undefined) { pending.get(d.id)?.(d); pending.delete(d.id); } };
const send = (method, params = {}, sessionId) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); });
const results = [];
try {
  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }, sessionId);
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.result?.value;
  const click = (text) => ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return !!b; })()`);
  // Each realm is several places (one URL each). Load Demo once in Clockspire; the same world then opens everywhere.
  const PLACES = {
    clockspire: ['', 'drifters', 'focus', 'observatory', 'archive', 'final-chamber'],
    'gilded-abyss': ['', 'ledger', 'contracts', 'observatory'],
  };
  let clicked = false;
  for (const realm of Object.keys(PLACES)) {
    await send('Page.navigate', { url: `${HOST}/${realm}/` }, sessionId);
    await sleep(1800);
    await ev(`document.querySelector('#threshold-skip')?.click()`);
    if (!clicked) {
      clicked = await click('Load Demo');
      await sleep(1500);
    }
    for (const segment of PLACES[realm]) {
      await ev(`(() => { history.pushState(null, '', '/${realm}/${segment}'); dispatchEvent(new PopStateEvent('popstate', { state: null })); return true; })()`);
      await sleep(1500);
      await ev('window.scrollTo(0, 0)');
      await sleep(400);
      const seen = await ev(`({
        place: document.documentElement.dataset.place ?? null,
        kind: document.querySelector('[data-testid="world-kind"]')?.textContent ?? null,
        caption: document.querySelector('[data-testid="decay-caption"]')?.textContent ?? null,
        overlay: document.querySelector('.decay-layer')?.getAttribute('data-level') ?? null,
        chronicle: document.querySelector('#chronicle-heading')?.textContent ?? null,
        runway: document.querySelector('#runway')?.textContent?.slice(0, 160) ?? null,
        height: document.documentElement.scrollHeight,
      })`);
      const name = `showcase-${realm}-${segment || 'home'}`;
      // Full page: grow the viewport to the page height and capture it (captureBeyondViewport leaves fixed layers black).
      const tall = Math.min(seen?.height ?? 860, 6000);
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: tall, deviceScaleFactor: 1, mobile: false }, sessionId);
      await sleep(1200);
      const full = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(full.result.data, 'base64'));
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }, sessionId);
      results.push({ name, clickedLoadDemo: clicked, ...seen });
    }
  }
  await send('Browser.close');
} finally {
  ws.close();
  child.kill();
  writeFileSync(path.join(outDir, 'showcase-shots.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}
