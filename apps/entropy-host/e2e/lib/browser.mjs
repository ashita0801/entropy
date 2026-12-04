// Shared helpers for the real-browser walkthrough scripts (headless Edge over the DevTools protocol,
// Node built-ins only). Used by inventory.mjs and walkthrough.e2e.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
// Port 4195: Node's fetch refuses 4190 (it is on the WHATWG "bad ports" list), which hid the sound files from the script.
export const HOST = process.env.ENTROPY_HOST ?? 'http://127.0.0.1:4195';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);

/** Starts the integrated host on the port of HOST if nothing answers there. Returns a stop function. */
export async function ensureHost() {
  try {
    const r = await fetch(`${HOST}/`);
    if (r.ok) return () => undefined;
  } catch {
    /* not running: start it */
  }
  const port = new URL(HOST).port;
  // Detached and left running on purpose: several scripts share this host and none may stop it under another.
  const child = spawn('node', [path.join(repo, 'apps', 'entropy-host', 'server.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore', detached: true });
  child.unref();
  for (let i = 0; i < 50; i += 1) {
    await sleep(100);
    try {
      if ((await fetch(`${HOST}/`)).ok) break;
    } catch {
      /* keep waiting */
    }
  }
  return () => undefined;
}

/**
 * Opens a browser. `automation: true` sets navigator.webdriver (the app then plays no story films and
 * no sounds). `automation: false` is a normal browser, used to check which sounds play.
 */
export async function launch({ port, automation = true, width = 1280, height = 860, args = [], tag = 'walk' }) {
  const profile = path.join(repo, 'logs', `e2e-profile-${tag}-${Date.now()}`);
  mkdirSync(profile, { recursive: true });
  const child = spawn(
    EDGE,
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', ...(automation ? ['--enable-automation'] : []), ...args, 'about:blank'],
    { stdio: 'ignore' },
  );
  let info;
  for (let i = 0; i < 100 && !info; i += 1) {
    try {
      info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    } catch {
      await sleep(100);
    }
  }
  if (!info) throw new Error('Edge did not open its debugging port.');
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id !== undefined) {
      const p = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) p?.reject(new Error(`${d.error.message} ${d.error.data ?? ''}`));
      else p?.resolve(d.result);
    } else for (const l of listeners) l(d);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
    });

  async function newPage(url, { init } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const log = { errors: [], consoleErrors: [], requests: [], dialogs: [], badResponses: [] };
    listeners.push((e) => {
      if (e.sessionId !== sessionId) return;
      if (e.method === 'Runtime.exceptionThrown') {
        const d = e.params.exceptionDetails;
        log.errors.push(`${d.text} ${(d.exception?.description ?? d.exception?.value ?? '').toString().split('\n')[0]}`.trim());
      }
      if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') log.consoleErrors.push(e.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      if (e.method === 'Network.requestWillBeSent') log.requests.push(e.params.request.url);
      if (e.method === 'Network.responseReceived' && e.params.response.status >= 400) log.badResponses.push(`${e.params.response.status} ${e.params.response.url.replace(/^https?:\/\/[^/]+/, '')}`);
      if (e.method === 'Page.javascriptDialogOpening') log.dialogs.push(e.params.message);
    });
    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Network.enable', {}, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
    if (init) await send('Page.addScriptToEvaluateOnNewDocument', { source: init }, sessionId);
    const page = {
      targetId,
      sessionId,
      log,
      send: (method, params) => send(method, params, sessionId),
      async eval(expression) {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      async waitFor(expression, timeout = 8000, what = expression) {
        const t0 = Date.now();
        let last;
        while (Date.now() - t0 < timeout) {
          try {
            last = await page.eval(expression);
            if (last) return last;
          } catch (e) {
            last = String(e);
          }
          await sleep(80);
        }
        throw new Error(`Timed out waiting for ${what} (last: ${JSON.stringify(last)})`);
      },
      async goto(target) {
        await send('Page.navigate', { url: target }, sessionId);
        await page.waitFor("document.readyState === 'complete'", 15000, 'page load');
        await sleep(400);
      },
      /** Clicks the first visible, enabled button whose text or aria-label equals `text`. */
      clickButton: (text) =>
        page.eval(`(() => { const t = ${JSON.stringify(text)}; const b = [...document.querySelectorAll('button, summary, a, [role=button]')].find(b => (b.textContent.trim() === t || b.getAttribute('aria-label') === t) && !b.disabled && b.getClientRects().length); if (!b) return false; b.click(); return true; })()`),
      click: (selector) => page.eval(`(() => { const b = document.querySelector(${JSON.stringify(selector)}); if (!b || b.disabled) return false; b.click(); return true; })()`),
      /** Types like a person: focus, select all, then insert text through the browser's input pipeline. */
      async type(selector, text) {
        const ok = await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return false; e.focus(); if (e.select) e.select(); return true; })()`);
        if (!ok) throw new Error(`no field ${selector}`);
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }, sessionId);
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }, sessionId);
        if (text !== '') await send('Input.insertText', { text }, sessionId);
      },
      async setSelect(selector, value) {
        await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      },
      async setRange(selector, value) {
        await page.eval(`(() => { const s = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(s, ${JSON.stringify(String(value))}); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
      },
      text: (selector) => page.eval(`document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? null`),
      exists: (selector) => page.eval(`!!document.querySelector(${JSON.stringify(selector)})`),
      count: (selector) => page.eval(`document.querySelectorAll(${JSON.stringify(selector)}).length`),
      /** Moves between places of a realm without a reload (the way Back and Forward do), then waits for it. */
      async place(realm, segment) {
        const ids = { '': realm === 'clockspire' ? 'sanctum' : 'hall', archive: 'archive', drifters: 'drifters', focus: 'focus', observatory: 'observatory', 'final-chamber': 'final', ledger: 'ledger', contracts: 'contracts' };
        const want = ids[segment] ?? segment;
        await page.eval(`(() => { history.pushState(null, '', '/${realm}/${segment}'); dispatchEvent(new PopStateEvent('popstate', { state: null })); return true; })()`);
        await page.waitFor(`document.documentElement.dataset.place === ${JSON.stringify(want)}`, 8000, `place ${want}`);
        await sleep(700);
      },
      /** Like press, for a button whose text matches a regular expression (given as source text, e.g. '^Confirm'). */
      async pressLike(source, timeout = 5000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
          const ok = await page.eval(`(() => { const re = new RegExp(${JSON.stringify(source)}, 'i'); const b = [...document.querySelectorAll('button')].find((x) => re.test(x.textContent.trim()) && !x.disabled && x.getClientRects().length); if (!b) return false; b.click(); return true; })()`);
          if (ok) return true;
          await sleep(120);
        }
        throw new Error(`no enabled button matching /${source}/`);
      },
      /** Waits for a button to appear and be enabled, without pressing it. */
      async enabled(source, timeout = 3000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
          const ok = await page.eval(`(() => { const re = new RegExp(${JSON.stringify(source)}, 'i'); return [...document.querySelectorAll('button')].some((x) => re.test(x.textContent.trim()) && !x.disabled && x.getClientRects().length); })()`);
          if (ok) return true;
          await sleep(120);
        }
        return false;
      },
      /** Waits for a visible, enabled button (like a patient person) and presses it. Throws if it never appears. */
      async press(text, timeout = 5000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
          if (await page.clickButton(text)) return true;
          await sleep(120);
        }
        throw new Error(`button "${text}" never became available`);
      },
      async shot(file) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
        (await import('node:fs')).writeFileSync(file, Buffer.from(data, 'base64'));
      },
    };
    if (url) await page.goto(url);
    return page;
  }

  async function close() {
    await Promise.race([send('Browser.close').catch(() => undefined), sleep(3000)]);
    ws.close();
    child.kill();
  }
  return { newPage, close, send };
}

/** Everything a visitor can interact with on the current page, with its visible name and state. */
export const INVENTORY_JS = `(() => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.value || e.getAttribute('title') || e.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 70);
  const out = [];
  document.querySelectorAll('button, a[href], input, select, textarea, summary, [role=button], [role=tab], [tabindex]:not([tabindex="-1"])').forEach((e) => {
    if (!vis(e)) return;
    out.push({ tag: e.tagName.toLowerCase(), type: e.getAttribute('type') || '', id: e.id || '', name: name(e), disabled: !!e.disabled, href: e.getAttribute('href') || '' });
  });
  return out;
})()`;
