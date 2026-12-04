// Screenshots of the Decay demo in Clockspire and Gilded Abyss at Now and +12 days (headless Edge).
//   node apps/entropy-host/e2e/decay.shots.mjs [outDir]   (host running at http://127.0.0.1:4173)
// Uses the non-camera day-scrub buttons in Clockspire and the slider in Gilded Abyss. Writes PNGs
// and a JSON summary of the caption and overlay level seen at each step.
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
const profile = path.join(repo, 'logs', `e2e-profile-decay-${Date.now()}`);
mkdirSync(profile, { recursive: true });
setTimeout(() => process.exit(2), 180_000);
const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=9338', `--user-data-dir=${profile}`, '--no-first-run', '--enable-automation', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let info;
for (let i = 0; i < 100 && !info; i += 1) {
  try { info = await (await fetch('http://127.0.0.1:9338/json/version')).json(); } catch { await sleep(100); }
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
  const shot = async (name) => {
    await sleep(700);
    const seen = await ev(`({ caption: document.querySelector('[data-testid="decay-caption"]')?.textContent, overlay: document.querySelector('.decay-layer')?.getAttribute('data-level') ?? null, kind: document.querySelector('[data-testid="world-kind"]')?.textContent })`);
    const { result } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(result.data, 'base64'));
    results.push({ name, ...seen });
  };
  for (const realm of ['clockspire', 'gilded-abyss']) {
    await send('Page.navigate', { url: `${HOST}/${realm}/` }, sessionId);
    await sleep(1800);
    await ev(`document.querySelector('#threshold-skip')?.click()`);
    await click('Load Decay Demo');
    await sleep(200);
    await click('Open Decay demo');
    await sleep(800);
    // The Decay layer and the Observatory slider live in each realm's Observatory place (Back/Forward-style move, no reload).
    await ev(`(() => { history.pushState(null, '', '/${realm}/observatory'); dispatchEvent(new PopStateEvent('popstate', { state: null })); return true; })()`);
    await sleep(1200);
    await ev('window.scrollTo(0, 0)');
    await shot(`decay-${realm}-now`);
    // +12 days: set the slider to 288 hours through React's input event.
    await ev(`(() => { const s = document.querySelector('.observatory input[type="range"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(s, '300'); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
    await shot(`decay-${realm}-plus12`);
  }
  await send('Browser.close');
} finally {
  ws.close();
  child.kill();
  writeFileSync(path.join(outDir, 'decay-shots.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}
