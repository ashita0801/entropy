// Full-page screenshots of both realms at the directive's widths, with an overflow check.
//   node apps/entropy-host/e2e/visual.e2e.mjs [outDir]
// Requires the host at http://127.0.0.1:4173. Uses a throwaway Edge profile; loads the demo first.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const outDir = process.argv[2] ?? path.join(repo, 'logs', 'screens');
mkdirSync(outDir, { recursive: true });
// ENTROPY_HOST lets a run use its own host (for example http://127.0.0.1:4190) so no other process can stop it mid-run.
const HOST = process.env.ENTROPY_HOST ?? 'http://127.0.0.1:4173';
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const WIDTHS = [320, 390, 768, 1280, 1440, 1920];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = path.join(repo, 'logs', `e2e-profile-visual-${Date.now()}`);
mkdirSync(profile, { recursive: true });
setTimeout(() => { console.error('global timeout'); process.exit(2); }, 240_000);

const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=9336', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let info;
for (let i = 0; i < 100 && !info; i += 1) {
  try { info = await (await fetch('http://127.0.0.1:9336/json/version')).json(); } catch { await sleep(100); }
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== undefined) { pending.get(d.id)?.(d); pending.delete(d.id); } };
const send = (method, params = {}, sessionId) => Promise.race([
  new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); }),
  sleep(20000).then(() => ({ timeout: method })),
]);
const results = [];
try {
  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.result?.value;
  // The Threshold landing page (static, no world needed).
  await send('Page.navigate', { url: `${HOST}/` }, sessionId);
  await sleep(1200);
  for (const width of WIDTHS) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 }, sessionId);
    await sleep(400);
    const metrics = await ev(`({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, height: document.documentElement.scrollHeight, offenders: [] })`);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
    const file = path.join(outDir, `threshold-${width}.png`);
    if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    results.push({ realm: 'threshold', width, ...metrics, horizontalOverflow: metrics ? metrics.scrollWidth > metrics.innerWidth : null, file });
  }
  for (const realm of ['clockspire', 'gilded-abyss']) {
    await send('Page.navigate', { url: `${HOST}/${realm}/` }, sessionId);
    await sleep(1500);
    await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Load Demo'); b?.click(); return !!b; })()`);
    await sleep(800);
    // Dismiss the Threshold so the realm itself is captured.
    await ev(`document.querySelector('#threshold-skip')?.click()`);
    for (const width of WIDTHS) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 }, sessionId);
      await sleep(600);
      const metrics = await ev(`({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        height: document.documentElement.scrollHeight,
        // Elements that stick out past the viewport (the cause of any horizontal overflow).
        offenders: [...document.querySelectorAll('body *')]
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.right > window.innerWidth + 1)
          .sort((a, b) => b.r.right - a.r.right)
          .slice(0, 5)
          .map(({ el, r }) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\\s+/).join('.') : '') + ' right=' + Math.round(r.right)),
      })`);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
      const file = path.join(outDir, `${realm}-${width}.png`);
      if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
      results.push({ realm, width, ...metrics, horizontalOverflow: metrics ? metrics.scrollWidth > metrics.innerWidth : null, file });
    }
    // Reduced-motion still frame at desktop width.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await sleep(500);
    const still = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
    if (still.result?.data) writeFileSync(path.join(outDir, `${realm}-reduced-motion.png`), Buffer.from(still.result.data, 'base64'));
    await send('Emulation.setEmulatedMedia', { features: [] }, sessionId);
  }
  await send('Browser.close');
} finally {
  ws.close();
  child.kill();
  writeFileSync(path.join(outDir, 'visual-report.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results.map((r) => `${r.realm} ${r.width}px overflow=${r.horizontalOverflow} height=${r.height}${r.horizontalOverflow ? ` offenders=${(r.offenders ?? []).join(' | ')}` : ''}`), null, 2));
  process.exit(0);
}
