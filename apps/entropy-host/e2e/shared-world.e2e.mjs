// Real-browser acceptance run for the integrated host (Microsoft Edge, headless, throwaway profile).
// Node built-ins only: a minimal Chrome DevTools Protocol client over Node's global WebSocket.
//
//   node apps/entropy-host/e2e/shared-world.e2e.mjs [reportPath]
//
// Requires the host to be running at http://127.0.0.1:4173 (`pnpm --filter @entropy/host start`).
// Checks: shared history across Clockspire and Gilded Abyss tabs, cross-tab updates, Reset Demo,
// a stale command after a missed notification, reload persistence, and offline operation with
// internet unreachable (host resolver blocks every host except 127.0.0.1) and no remote requests.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
// ENTROPY_HOST lets a run use its own host (for example http://127.0.0.1:4190) that no other process stops.
const HOST = process.env.ENTROPY_HOST ?? 'http://127.0.0.1:4173';
/** Events in the main demo seed (`SHOWCASE_EVENT_COUNT` in packages/entropy-core/src/showcase.ts). */
const DEMO_EVENTS = 41; // 26 current events plus 15 of earlier history for the runway estimate (DEC-38)
const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
/**
 * Each realm is several places, one per URL (packages/entropy-ui/src/places.ts; place lists in each App.tsx).
 * Place id -> URL segment after the realm base, for the places this run uses, and where each realm shows
 * its Chronicle. World controls are at the first place (sanctum / hall).
 */
const PLACES = {
  clockspire: { segments: { sanctum: '', archive: 'archive' }, home: 'sanctum', chronicle: 'archive' },
  'gilded-abyss': { segments: { hall: '', ledger: 'ledger', observatory: 'observatory' }, home: 'hall', chronicle: 'observatory' },
};
const reportPath = process.argv[2] ?? path.join(repo, 'logs', 'e2e-report.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function record(name, pass, detail = {}) {
  results.push({ name, pass, ...detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail.note ? `  (${detail.note})` : ''}`);
}

async function launchEdge(port, profile, extraArgs = []) {
  const edge = EDGE_CANDIDATES.find((p) => existsSync(p));
  if (!edge) throw new Error('Microsoft Edge not found.');
  // A fresh profile per run: an empty origin, and no lock held by an earlier browser.
  profile = `${profile}-${Date.now()}`;
  mkdirSync(profile, { recursive: true });
  const child = spawn(
    edge,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      // Sets navigator.webdriver, the app's own switch for automated browsers: no story films (storyActs.ts).
      '--enable-automation',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--disable-features=msEdgeSidebarV2,EdgeCollections',
      ...extraArgs,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 100; i += 1) {
    try {
      const info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      return { child, wsUrl: info.webSocketDebuggerUrl, version: info.Browser };
    } catch {
      await sleep(100);
    }
  }
  child.kill();
  throw new Error('Edge did not open its debugging port.');
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.id !== undefined) {
        const p = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) p?.reject(new Error(`${data.error.message} ${data.error.data ?? ''}`));
        else p?.resolve(data.result);
      } else {
        for (const listener of this.listeners) listener(data);
      }
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() {
    this.ws.close();
  }
}

/** One tab. Records every network request so remote ones can be detected. */
async function openTab(cdp, url, { disableBroadcastChannel = false } = {}) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const requests = [];
  const console_ = [];
  cdp.listeners.push((event) => {
    if (event.sessionId !== sessionId) return;
    if (event.method === 'Network.requestWillBeSent') requests.push(event.params.request.url);
    if (event.method === 'Runtime.exceptionThrown') {
      const d = event.params.exceptionDetails;
      console_.push(`${d.text} ${(d.exception?.description ?? d.exception?.value ?? '').toString().split('\n')[0]}`.trim());
    }
  });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Network.enable', {}, sessionId);
  if (disableBroadcastChannel) {
    // Simulates a tab that missed every update: no BroadcastChannel hints and no focus or
    // visibility re-reads (the app's normal recovery paths), so its next command really is stale.
    await cdp.send(
      'Page.addScriptToEvaluateOnNewDocument',
      {
        source: `delete window.BroadcastChannel;
          const add = EventTarget.prototype.addEventListener;
          EventTarget.prototype.addEventListener = function (type, ...rest) {
            if ((this === window && type === 'focus') || (this === document && type === 'visibilitychange')) return;
            return add.call(this, type, ...rest);
          };`,
      },
      sessionId,
    );
  }
  const realm = new URL(url).pathname.split('/')[1];
  const tab = {
    targetId,
    sessionId,
    requests,
    errors: console_,
    async eval(expression) {
      const result = await cdp.send(
        'Runtime.evaluate',
        { expression, awaitPromise: true, returnByValue: true },
        sessionId,
      );
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    },
    async waitFor(expression, timeout = 8000) {
      const start = Date.now();
      let last;
      while (Date.now() - start < timeout) {
        try {
          last = await tab.eval(expression);
          if (last) return last;
        } catch (error) {
          last = String(error);
        }
        await sleep(100);
      }
      throw new Error(`Timed out waiting for: ${expression} (last: ${JSON.stringify(last)})`);
    },
    async navigate(target, { ignoreCache = false } = {}) {
      if (ignoreCache) await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
      await cdp.send('Page.navigate', { url: target }, sessionId);
      await tab.waitFor("document.readyState === 'complete' && !!document.querySelector('h1')");
    },
    async reload() {
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
      await cdp.send('Page.reload', { ignoreCache: true }, sessionId);
      await sleep(300);
      await tab.waitFor("document.readyState === 'complete' && !!document.querySelector('h1')");
    },
    clickButton: (text) =>
      tab.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); if (!b) return false; b.click(); return true; })()`),
    async type(selector, text) {
      // The task form is in the Clockspire Sanctum; the money form is in the Ledger Chamber.
      if (selector.startsWith('#task-')) await tab.at('sanctum');
      if (selector.startsWith('#entry-')) await tab.at('ledger');
      await tab.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`);
      await tab.eval(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      await cdp.send('Input.insertText', { text }, sessionId);
    },
    /**
     * Moves to another place in the same realm without a reload, the way Back and Forward do (pushState
     * plus popstate), so the tab keeps its in-memory view. Waits until the app shows that place.
     */
    async at(placeId) {
      if ((await tab.eval('document.documentElement.dataset.place ?? ""')) === placeId) return;
      const url = `/${realm}/${PLACES[realm].segments[placeId]}`;
      await tab.eval(`(() => { history.pushState(null, '', ${JSON.stringify(url)}); dispatchEvent(new PopStateEvent('popstate', { state: null })); return true; })()`);
      try {
        await tab.waitFor(`document.documentElement.dataset.place === ${JSON.stringify(placeId)}`);
      } catch (error) {
        const where = await tab.eval(`JSON.stringify({ place: document.documentElement.dataset.place, url: location.pathname, dialogs: [...document.querySelectorAll('dialog[open], [role=dialog]')].map((d) => d.className || d.id) })`).catch(() => '?');
        throw new Error(`${error.message} at ${where}`);
      }
    },
    home: () => tab.at(PLACES[realm].home),
    async chronicle() {
      await tab.at(PLACES[realm].chronicle);
      return tab.eval(`document.querySelector('#chronicle-heading')?.textContent ?? ''`);
    },
    /** Waits until this tab's Chronicle shows `n` events. */
    async events(n) {
      await tab.at(PLACES[realm].chronicle);
      await tab.waitFor(`(document.querySelector('#chronicle-heading')?.textContent ?? '').includes('of ${n} events')`);
    },
    worldKind: () => tab.eval(`document.querySelector('[data-testid="world-kind"]')?.textContent ?? ''`),
    message: () => tab.eval(`document.querySelector('#message')?.textContent ?? ''`),
    /** Reads the authoritative IndexedDB directly: active pointer and the events of each generation. */
    storage: () =>
      tab.eval(`new Promise((resolve, reject) => {
        const open = indexedDB.open('entropy-world');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['meta', 'worlds', 'events'], 'readonly');
          const out = {};
          tx.objectStore('meta').get('active').onsuccess = (e) => { out.active = e.target.result; };
          tx.objectStore('worlds').getAll().onsuccess = (e) => { out.worlds = e.target.result; };
          tx.objectStore('events').getAll().onsuccess = (e) => {
            out.events = e.target.result.map((r) => ({ g: r.generationId, seq: r.seq, commandId: r.event.commandId, type: r.event.type }));
          };
          tx.oncomplete = () => { db.close(); resolve(out); };
        };
      })`),
    screenshot: async (file) => {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
      writeFileSync(file, Buffer.from(data, 'base64'));
    },
  };
  await tab.navigate(url);
  return tab;
}

/** Submits a form on the current place and returns the app's message, once it contains `expect` (if given). */
async function submitForm(tab, formId, expect) {
  const before = await tab.message();
  await tab.eval(`document.querySelector('#${formId} button[type=submit]').click()`);
  if (expect) await tab.waitFor(`(document.querySelector('#message')?.textContent ?? '').includes(${JSON.stringify(expect)})`);
  else await tab.waitFor(`(document.querySelector('#message')?.textContent ?? '') !== ${JSON.stringify(before)}`).catch(() => undefined);
  return tab.message();
}
const submitTask = (tab, expect) => submitForm(tab, 'new-task', expect);

const remote = (urls) => urls.filter((u) => !u.startsWith(HOST) && !u.startsWith('data:') && !u.startsWith('blob:') && u !== 'about:blank');
const count = (heading) => Number(/\((\d+) of (\d+) events\)/.exec(heading)?.[2] ?? NaN);

async function onlineRun() {
  const { child, wsUrl, version } = await launchEdge(9333, path.join(repo, 'logs', 'e2e-profile-online'));
  const cdp = new Cdp(wsUrl);
  await cdp.ready;
  try {
    record('browser launched', true, { note: version });
    const a = await openTab(cdp, `${HOST}/clockspire/`, { disableBroadcastChannel: true });
    await a.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'No world loaded yet'`);
    record('fresh origin has no world until Load Demo', true);

    const t0 = Date.now();
    await a.clickButton('Load Demo');
    await a.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`);
    const loadMs = Date.now() - t0;
    record('Load Demo opens the seeded demo in Clockspire', count(await a.chronicle()) === DEMO_EVENTS, { note: `${await a.chronicle()}; ${loadMs} ms` });

    const b = await openTab(cdp, `${HOST}/gilded-abyss/`);
    await b.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`);
    record('Gilded Abyss in a second tab shows the same history', count(await b.chronicle()) === DEMO_EVENTS, { note: await b.chronicle() });
    await b.home();
    record('mode label says shared world', (await b.eval(`document.querySelector('.world-mode').textContent`)).includes('Shared world'));

    // Tab C is a normal Clockspire tab (with BroadcastChannel); Tab A stays deaf to hints.
    const c = await openTab(cdp, `${HOST}/clockspire/`);
    await c.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`);
    await c.type('#task-title', 'Shared-world check');
    const createMessage = await submitTask(c);
    await c.events(DEMO_EVENTS + 1);
    record('task created in Clockspire is persisted', true, { note: createMessage });
    await b.events(DEMO_EVENTS + 1);
    record('Gilded Abyss receives the change through BroadcastChannel', true, { note: await b.chronicle() });

    const before = await a.storage();
    const g1 = before.active.generationId;
    await b.home();
    await b.clickButton('Reset Demo');
    await b.clickButton('Confirm reset');
    await b.events(DEMO_EVENTS);
    const afterReset = await b.storage();
    const g2 = afterReset.active.generationId;
    const g1Events = afterReset.events.filter((e) => e.g === g1).length;
    record('Reset Demo activates a fresh generation and keeps the old one', g2 !== g1 && g1Events === DEMO_EVENTS + 1, { note: `G1 ${g1} kept ${g1Events} events; G2 ${g2}` });

    // Tab A has no BroadcastChannel and no focus change: it still shows its old G1 view and submits against it.
    record('Tab A (missed notifications) still shows its old G1 view', count(await a.chronicle()) === DEMO_EVENTS, { note: await a.chronicle() });
    await a.type('#task-title', 'Prepared in stale tab');
    const staleMessage = await submitTask(a, 'out of date');
    const afterStale = await a.storage();
    const leaked = afterStale.events.filter((e) => e.g === g2).length;
    record('stale command is rejected and nothing is appended to G2', leaked === DEMO_EVENTS, { note: staleMessage });
    await a.events(DEMO_EVENTS);
    record('Tab A reconciles to G2', true, { note: await a.chronicle() });
    const g1After = afterStale.events.filter((e) => e.g === g1).length;
    record('G1 is unchanged by the stale attempt', g1After === DEMO_EVENTS + 1);

    await a.type('#task-title', 'After reconcile');
    await submitTask(a);
    await a.events(DEMO_EVENTS + 1);
    const seqs = (await a.storage()).events.filter((e) => e.g === g2).map((e) => e.seq);
    record('commands after reconciling append normally with contiguous seq', JSON.stringify(seqs) === JSON.stringify(Array.from({ length: DEMO_EVENTS + 1 }, (_, i) => i)), { note: JSON.stringify(seqs) });

    await a.reload();
    await a.events(DEMO_EVENTS + 1);
    record('reload preserves the active history', true, { note: await a.chronicle() });

    await a.screenshot(path.join(repo, 'logs', 'e2e-clockspire.png'));
    await b.screenshot(path.join(repo, 'logs', 'e2e-gilded-abyss.png'));
    const remoteRequests = [...remote(a.requests), ...remote(b.requests), ...remote(c.requests)];
    record('no remote network requests', remoteRequests.length === 0, { note: remoteRequests.join(', ') || 'none' });
    const errors = [...a.errors, ...b.errors, ...c.errors];
    record('no uncaught page errors', errors.length === 0, { note: errors.join(' | ') || 'none' });
    return { version };
  } finally {
    await closeEdge(cdp, child);
  }
}

/** Closes the whole browser (all child processes) through CDP, then the launcher. */
async function closeEdge(cdp, child) {
  await Promise.race([cdp.send('Browser.close').catch(() => undefined), sleep(3000)]);
  cdp.close();
  child.kill();
}

async function offlineRun() {
  // Internet unavailable: every host name except 127.0.0.1 fails to resolve. The local host stays up.
  const profile = path.join(repo, 'logs', 'e2e-profile-offline');
  const { child, wsUrl } = await launchEdge(9334, profile, ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']);
  const cdp = new Cdp(wsUrl);
  await cdp.ready;
  try {
    // Any page on the local origin will do for the probe; a realm page has no first-visit film.
    const probe = await openTab(cdp, `${HOST}/clockspire/`).catch(() => undefined);
    const internet = probe
      ? await probe.eval(`fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'reachable', () => 'unreachable')`)
      : 'n/a';
    record('internet is unreachable in this browser', internet === 'unreachable', { note: `fetch https://example.com -> ${internet}` });

    const a = await openTab(cdp, `${HOST}/clockspire/`);
    await a.clickButton('Load Demo');
    await a.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`);
    await a.reload();
    await a.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`);
    record('offline: Clockspire hard-reloads and opens the demo', count(await a.chronicle()) === DEMO_EVENTS);
    await a.type('#task-title', 'Offline task');
    const offlineMessage = await submitTask(a);
    await a.events(DEMO_EVENTS + 1);
    record('offline: a command is accepted and persisted', true, { note: offlineMessage });

    const b = await openTab(cdp, `${HOST}/gilded-abyss/`);
    await b.events(DEMO_EVENTS + 1);
    await b.type('#entry-amount', '12.50');
    await b.type('#entry-label', 'Offline expense');
    await submitForm(b, 'new-entry');
    await b.events(DEMO_EVENTS + 2);
    record('offline: Gilded Abyss records an expense in the same history', true, { note: await b.chronicle() });

    await a.reload();
    await a.events(DEMO_EVENTS + 2);
    record('offline: history survives another reload', true, { note: await a.chronicle() });
    const remoteRequests = [...remote(a.requests), ...remote(b.requests)];
    record('offline: no required remote request', remoteRequests.length === 0, { note: remoteRequests.join(', ') || 'none' });
  } finally {
    await closeEdge(cdp, child);
  }
}

let environment = {};
try {
  environment = await onlineRun();
} catch (error) {
  record('online run completed', false, { note: String(error) });
}
try {
  await offlineRun();
} catch (error) {
  record('offline run completed', false, { note: String(error) });
}
const report = {
  ranAt: new Date().toISOString(),
  host: HOST,
  browser: environment.version ?? 'unknown',
  passed: results.filter((r) => r.pass).length,
  failed: results.filter((r) => !r.pass).length,
  results,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`\n${report.passed} passed, ${report.failed} failed. Report: ${reportPath}`);
process.exitCode = report.failed === 0 ? 0 : 1;
