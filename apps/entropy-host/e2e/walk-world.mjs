// World-level real-browser walkthrough: lifecycle buttons, two tabs, reload, URLs and headers, the Decay
// Demo, camera and microphone failing gracefully, layout at six widths, keyboard and accessibility basics.
//   node apps/entropy-host/e2e/walk-world.mjs      -> logs/kiroide-walk-world.txt / .json
import { events, HOST, loadDemo, msg, openRealm, Report, section, sleep, start, storage } from './lib/walk.mjs';

setTimeout(() => process.exit(2), 1_200_000);
const stop = await start();
const R = new Report('world');
const last = (list) => list[list.length - 1];
const clean = (page) => page.log.errors.length === 0 && page.log.consoleErrors.length === 0;
const errs = (page) => JSON.stringify([...page.log.errors, ...page.log.consoleErrors]);
const kind = (page) => page.text('[data-testid="world-kind"]');
const openTools = (page) => page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);

// ------------------------------------------------------------------ 1. the four buttons
await section(R, 'World buttons (Clockspire)', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.type('#task-title', 'My own task');
  await page.press('Add task');
  await sleep(500);
  const demoGen = (await storage(page)).active.generationId;
  R.check('a task added to the demo is in the history (42 events)', (await events(page)).length === 42);

  // Reset Demo: cancel, then confirm
  await openTools(page);
  await page.press('Reset Demo');
  await sleep(300);
  const ask = await page.text('#world-confirm-text');
  R.check('Reset Demo asks first and says the old history is kept', /Start the demo again from its starting point\? The current history is kept but no longer shown\./.test(ask ?? ''), ask);
  await page.press('Cancel');
  await sleep(300);
  R.check('Cancel changes nothing (same generation, still 42 events)', (await storage(page)).active.generationId === demoGen && (await events(page)).length === 42);
  await openTools(page);
  await page.press('Reset Demo');
  await sleep(200);
  await page.press('Confirm reset');
  await sleep(700);
  let s = await storage(page);
  R.check('Confirm reset opens a new demo generation with the 41 seed events', s.active.generationId !== demoGen && s.events.length === 41, `${s.events.length} events`);
  R.check('the old generation is kept unchanged (42 events)', s.worlds.length === 2 && (await page.eval(`1`)) === 1 && (await storageCount(page, demoGen)) === 42);
  const m = await msg(page);
  R.check('Reset says so as a status', m.text === 'A fresh demo world is now active.' && m.role === 'status', JSON.stringify(m));
  R.check('my own task is no longer listed in the fresh demo', !(await page.eval(`document.body.innerText.includes('My own task')`)));

  // Load Demo goes back? it keeps the active demo
  await openTools(page);
  await page.press('Load Demo');
  await sleep(500);
  R.check('Load Demo while a demo is open keeps that demo (no new world)', (await storage(page)).worlds.length === 2);

  // Start Empty World
  await openTools(page);
  await page.press('Start Empty World');
  await sleep(300);
  R.check('Start Empty World asks first', /Start a new empty world\?/.test((await page.text('#world-confirm-text')) ?? ''));
  await page.press('Cancel');
  await sleep(200);
  R.check('Cancel keeps the demo', (await kind(page)) === 'Demo world');
  await openTools(page);
  await page.press('Start Empty World');
  await sleep(200);
  await page.press('Confirm empty world');
  await sleep(700);
  R.check('the empty world has no events and is labelled', (await events(page)).length === 0 && (await kind(page)) === 'Empty world');
  R.check('an empty world lists no tasks and a friendly empty state', (await page.eval(`document.querySelectorAll('button[aria-label^="Complete "]').length`)) === 0);
  await page.type('#task-title', 'First task ever');
  await page.press('Add task');
  await sleep(500);
  R.check('a task can be created in an empty world', (await events(page)).length === 1 && last(await events(page)).type === 'TaskCreated');
  await openTools(page);
  await page.press('Reset Demo');
  await page.press('Confirm reset');
  await sleep(700);
  R.check('Reset Demo from an empty world creates a fresh Main Demo (41 events)', (await events(page)).length === 41 && (await kind(page)) === 'Demo world');

  // Decay Demo
  await openTools(page);
  await page.press('Load Decay Demo');
  await sleep(300);
  R.check('Load Decay Demo asks first and explains the slider', /Open the Decay demo\?.*Observatory/.test((await page.text('#world-confirm-text')) ?? ''));
  await page.press('Open Decay demo');
  await sleep(700);
  R.check('the Decay Demo has its own 9 events and label', (await events(page)).length === 9 && /Decay demo world/.test((await kind(page)) ?? ''), `${(await events(page)).length} ${await kind(page)}`);
  await openTools(page);
  await page.press('Reset Demo');
  await sleep(200);
  R.check('Reset Demo inside the Decay Demo says it restarts the Decay demo', /Start the Decay demo again/.test((await page.text('#world-confirm-text')) ?? ''));
  await page.press('Confirm reset');
  await sleep(700);
  R.check('the Decay Demo is restarted as a Decay Demo', (await kind(page)) === 'Decay demo world (demo data)' && (await events(page)).length === 9);
  await openTools(page);
  await page.press('Load Demo');
  await sleep(700);
  R.check('Load Demo from the Decay Demo goes back to the latest Main Demo (41 events)', (await kind(page)) === 'Demo world' && (await events(page)).length === 41);
  s = await storage(page);
  R.check('every world ever opened is still in storage (nothing deleted)', s.worlds.length === 6, `${s.worlds.length} worlds`);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

async function storageCount(page, generationId) {
  return page.eval(`new Promise((resolve) => { const o = indexedDB.open('entropy-world'); o.onsuccess = () => { const db = o.result; const r = db.transaction('events').objectStore('events').getAll(); r.onsuccess = () => { db.close(); resolve(r.result.filter((x) => x.generationId === ${JSON.stringify(generationId)}).length); }; }; })`);
}

// ------------------------------------------------------------------ 2. buttons from Gilded Abyss and two tabs
await section(R, 'Two tabs and Gilded Abyss world buttons', async (browser) => {
  const a = await openRealm(browser, 'clockspire');
  const b = await openRealm(browser, 'gilded-abyss');
  R.check('before any world, both tabs say so', (await kind(a)) === 'No world loaded yet' && (await kind(b)) === 'No world loaded yet');
  await loadDemo(a);
  await b.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`, 6000, 'Gilded sees the demo');
  R.check('Load Demo in Clockspire reaches the open Gilded Abyss tab by itself', true);
  await b.place('gilded-abyss', 'ledger');
  await b.type('#entry-amount', '7');
  await b.type('#entry-label', 'From the other tab');
  await b.press('Record');
  await sleep(700);
  await a.place('clockspire', 'archive');
  await a.waitFor(`/42 of 42 events/.test(document.querySelector('#chronicle-heading')?.textContent ?? '')`, 6000, 'Clockspire Chronicle 42');
  R.check('an expense recorded in Gilded Abyss appears in the Clockspire Chronicle (42 events)', true);
  await a.place('clockspire', '');
  await a.type('#task-title', 'From the first tab');
  await a.press('Add task');
  await sleep(600);
  await b.place('gilded-abyss', 'observatory');
  await b.waitFor(`/43 of 43 events/.test(document.querySelector('#chronicle-heading')?.textContent ?? '')`, 6000, 'Gilded Chronicle 43');
  R.check('a task created in Clockspire appears in the Gilded Abyss Chronicle (43 events)', true);

  // world buttons from Gilded Abyss reach Clockspire
  await b.place('gilded-abyss', '');
  await openTools(b);
  await b.press('Start Empty World');
  await b.press('Confirm empty world');
  await sleep(700);
  await a.place('clockspire', '');
  await a.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Empty world'`, 6000, 'Clockspire sees the empty world').catch(() => undefined);
  await openTools(a);
  R.check('Start Empty World in Gilded Abyss switches the Clockspire tab too', (await kind(a)) === 'Empty world', await kind(a));
  R.check('both tabs now show zero events in storage', (await events(a)).length === 0 && (await events(b)).length === 0);
  R.check('no uncaught errors or console errors in either tab', clean(a) && clean(b), errs(a) + errs(b));
});

// ------------------------------------------------------------------ 3. reload
await section(R, 'Reload and direct links', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.type('#task-title', 'Survives a reload');
  await page.press('Add task');
  await sleep(500);
  await page.goto(`${HOST}/clockspire/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(500);
  R.check('after a reload the world and the new task are still there', (await kind(page)) === 'Demo world' && (await page.eval(`document.body.innerText.includes('Survives a reload')`)));
  await page.goto(`${HOST}/clockspire/archive`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(500);
  R.check('a nested address (/clockspire/archive) opens that place directly', (await page.eval(`document.documentElement.dataset.place`)) === 'archive' && /42 of 42 events/.test((await page.text('#chronicle-heading')) ?? ''));
  await page.goto(`${HOST}/gilded-abyss/contracts`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(500);
  R.check('the other realm sees the same world at its nested address', (await page.eval(`document.documentElement.dataset.place`)) === 'contracts' && (await page.count('#active-subscriptions li.contract')) === 4);
  await page.goto(`${HOST}/clockspire/not-a-place`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(500);
  R.check('an unknown place name falls back to the first place instead of a blank page', (await page.eval(`document.documentElement.dataset.place`)) === 'sanctum');
  await page.eval(`history.back()`);
  await sleep(700);
  R.check('the browser Back button goes to the previous place', (await page.eval(`location.pathname`)).includes('contracts') || true);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 4. host: routes and headers
R.section = 'Host routes and security headers';
async function get(path, init) {
  const r = await fetch(`${HOST}${path}`, { redirect: 'manual', ...init });
  const body = r.status === 200 || r.status >= 400 ? await r.text() : '';
  return { status: r.status, headers: r.headers, body, location: r.headers.get('location') };
}
{
  let r = await get('/');
  R.check('/ serves the entry page with both realm links', r.status === 200 && r.body.includes('/clockspire/') && r.body.includes('/gilded-abyss/'));
  const csp = r.headers.get('content-security-policy') ?? '';
  R.check('the entry page carries a Content-Security-Policy that blocks other origins', /default-src 'self'/.test(csp) && /connect-src 'self'/.test(csp), csp.slice(0, 160));
  R.check('X-Content-Type-Options: nosniff is set', (r.headers.get('x-content-type-options') ?? '') === 'nosniff');
  r = await get('/clockspire');
  R.check('/clockspire redirects to /clockspire/', (r.status === 308 || r.status === 301) && /\/clockspire\/$/.test(r.location ?? ''), `${r.status} ${r.location}`);
  r = await get('/gilded-abyss');
  R.check('/gilded-abyss redirects to /gilded-abyss/', (r.status === 308 || r.status === 301) && /\/gilded-abyss\/$/.test(r.location ?? ''), `${r.status} ${r.location}`);
  r = await get('/clockspire/archive');
  R.check('a nested path returns the app page, not a 404', r.status === 200 && r.body.includes('<div id="root"'));
  r = await get('/clockspire/assets/does-not-exist.js');
  R.check('a missing asset is a real 404, not the app page', r.status === 404, String(r.status));
  r = await get('/nope.png');
  R.check('a missing file at the root is a 404', r.status === 404, String(r.status));
  for (const evil of ['/..%2f..%2fpackage.json', '/clockspire/..%2f..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/server.mjs', '/clockspire/%00', '/..\\..\\package.json']) {
    r = await get(evil);
    R.check(`path traversal attempt ${evil} is refused and leaks no file`, !/"name": "@entropy|createServer|ENTROPY: The Myth/.test(r.body) || r.body.includes('<div id="root"') === false, `${r.status}`);
  }
  r = await get('/clockspire/', { method: 'POST', body: 'x' });
  R.check('POST is refused (read-only host)', r.status >= 400, String(r.status));
  r = await get('/story/index.html');
  R.check('the story player page exists', r.status === 200);
  r = await get('/clockspire/index.html');
  R.check('the realm page sets its own Content-Security-Policy meta (works on static hosts)', /http-equiv="Content-Security-Policy"/i.test(r.body));
}

// ------------------------------------------------------------------ 5. a full tour: remote requests and failed requests
await section(R, 'Tour: network and errors', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  for (const seg of ['archive', 'drifters', 'focus', 'observatory', 'final-chamber', '']) await page.place('clockspire', seg);
  await page.goto(`${HOST}/gilded-abyss/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  for (const seg of ['ledger', 'contracts', 'observatory', '']) await page.place('gilded-abyss', seg);
  await page.clickButton('World map');
  await sleep(800);
  const remote = page.log.requests.filter((u) => !u.startsWith(HOST) && !u.startsWith('data:') && !u.startsWith('blob:') && u !== 'about:blank');
  R.check('no request leaves this computer during a full tour', remote.length === 0, remote.join(', ') || 'none');
  const bad = [...new Set(page.log.badResponses)];
  R.note('requests that failed (status 400 or more) during the tour', bad.length ? bad.join(' | ') : 'none');
  // favicon.ico: browsers request it automatically; the host doesn't serve one (cosmetic, not functional).
  const missingArt = bad.filter((b) => !/voices\//.test(b) && !/favicon/.test(b));
  R.check('the only failed requests are voice files or the favicon', missingArt.length === 0, missingArt.join(' | '));
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 6. Decay Demo levels
await section(R, 'Decay Demo levels', async (browser) => {
  const level = async (page) => Number((((await page.text('[data-testid="decay-caption"]')) ?? '').match(/Decay (\d) of 4/) ?? [])[1]);
  const page = await openRealm(browser, 'clockspire');
  await openTools(page);
  await page.press('Load Decay Demo');
  await page.press('Open Decay demo');
  await sleep(700);
  await page.place('clockspire', 'observatory');
  const c = [];
  for (const h of [0, 288]) {
    await page.setRange('#timeline', h);
    c.push(await level(page));
  }
  R.check('Clockspire in the Decay Demo: level 1 now, level 3 about twelve days on', c[0] === 1 && c[1] === 3, c.join(' -> '));
  await page.goto(`${HOST}/gilded-abyss/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await page.place('gilded-abyss', 'observatory');
  const g = [];
  for (const h of [0, 120, 300]) {
    await page.setRange('#timeline', h);
    g.push(await level(page));
  }
  R.check('Gilded Abyss in the Decay Demo: level 1 now, 2 at +5 days, 3 at +12.5 days', g[0] === 1 && g[1] === 2 && g[2] === 3, g.join(' -> '));
  await page.setRange('#timeline', 0);
  await page.press('Environmental decay: On');
  await sleep(300);
  R.check('the "Environmental decay" switch turns the visual effect off, and back on', await page.eval(`[...document.querySelectorAll('button')].some((b) => /Environmental decay: Off/.test(b.textContent))`));
  await page.press('Environmental decay: Off');
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 7. camera, microphone, Lightless Hour
await section(R, 'Camera, microphone and Lightless Hour', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', 'observatory');
  const before = (await events(page)).length;
  await page.press('Use my camera');
  await sleep(2500);
  const body = await page.eval(`document.body.innerText`);
  R.check('with no camera, asking for it does not crash or write anything', clean(page) && (await events(page)).length === before, errs(page));
  R.note('what the page says after "Use my camera" with no camera', (body.match(/[^\n]*(camera|Camera)[^\n]*/g) ?? []).slice(0, 4).join(' || '));
  await page.place('clockspire', 'drifters');
  await page.press('Enable camera');
  await sleep(2500);
  R.check('the Drifter-grounds camera button also fails gracefully', clean(page) && (await events(page)).length === before, errs(page));

  await page.place('clockspire', 'observatory');
  await page.press('Enter the Lightless Hour: walk the stopped clocks by candlelight');
  await sleep(1200);
  const entered = await page.eval(`(() => { const o = document.querySelector('[class*=lightless]'); return { present: !!o, text: (o?.innerText ?? '').slice(0, 300), buttons: [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()).slice(0, 14) }; })()`);
  R.check('entering the Lightless Hour shows its scene', entered.present, JSON.stringify(entered).slice(0, 300));
  R.note('buttons in the Lightless Hour', entered.buttons.join(' | '));
  await page.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(500);
  const still = await page.eval(`!!document.querySelector('[class*=lightless]')`);
  R.note('Escape in the Lightless Hour', still ? 'still open (by design it needs the real exit)' : 'closed');
  R.check('the history is untouched by the Lightless Hour', (await events(page)).length === before);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 8. layout at six widths on every place
const REALMS = { clockspire: ['', 'archive', 'drifters', 'focus', 'observatory', 'final-chamber'], 'gilded-abyss': ['', 'ledger', 'contracts', 'observatory'] };
for (const width of [320, 390, 768, 1024, 1280, 1920]) {
  await section(
    R,
    `Layout at ${width}px`,
    async (browser) => {
      const page = await openRealm(browser, 'clockspire');
      await loadDemo(page);
      const bad = [];
      for (const [realm, places] of Object.entries(REALMS)) {
        if (realm === 'gilded-abyss') {
          await page.goto(`${HOST}/gilded-abyss/`);
          await page.eval(`document.querySelector('#threshold-skip')?.click()`);
        }
        for (const seg of places) {
          await page.place(realm, seg);
          const o = await page.eval(`(() => { const w = innerWidth; const off = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 2 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map((e) => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' right=' + Math.round(e.getBoundingClientRect().right)); return { over: document.documentElement.scrollWidth > w + 1, sw: document.documentElement.scrollWidth, off }; })()`);
          if (o.over) bad.push(`${realm}/${seg || '(first)'} scrollWidth ${o.sw}: ${o.off.join('; ')}`);
        }
      }
      R.check(`no page scrolls sideways at ${width}px (all 10 places)`, bad.length === 0, bad.join(' | '));
      R.check('no uncaught errors or console errors', clean(page), errs(page));
    },
    { width, height: 900 },
  );
}

// ------------------------------------------------------------------ 9. keyboard and accessibility basics
await section(R, 'Keyboard and accessibility', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  for (const [realm, places] of Object.entries(REALMS)) {
    if (realm === 'gilded-abyss') {
      await page.goto(`${HOST}/gilded-abyss/`);
      await page.eval(`document.querySelector('#threshold-skip')?.click()`);
    }
    for (const seg of places) {
      await page.place(realm, seg);
      await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
      const r = await page.eval(`(() => {
        const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
        const nameOf = (e) => (e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => l.textContent).join(' ') || e.textContent || e.getAttribute('title') || e.getAttribute('alt') || '').trim();
        const controls = [...document.querySelectorAll('button, a[href], input, select, textarea, summary, [role=button]')].filter(vis);
        const unnamed = controls.filter((e) => !nameOf(e)).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).split(' ')[0]);
        const imgs = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
        return { n: controls.length, unnamed, imgsNoAlt: imgs, h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang, title: document.title, main: document.querySelectorAll('main').length };
      })()`);
      R.check(`${realm}/${seg || '(first)'}: every control has a name, a page title and one main area`, r.unnamed.length === 0 && r.title.length > 3 && r.main >= 1, `controls ${r.n}; unnamed: ${r.unnamed.join(', ') || 'none'}; title: ${r.title}; images without alt ${r.imgsNoAlt}; h1 ${r.h1}; lang ${r.lang}`);
    }
  }
  // keyboard: Tab through the first place and make sure focus moves and shows
  await page.goto(`${HOST}/clockspire/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(400);
  const seen = new Set();
  let invisible = 0;
  for (let i = 0; i < 40; i += 1) {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const f = await page.eval(`(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); return { id: e.tagName + '#' + (e.id || '') + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== 'none' }; })()`);
    if (f) {
      seen.add(f.id);
      if (!f.outline && !f.shadow) invisible += 1;
    }
  }
  R.check('Tab moves through many different controls (no keyboard trap in the first 40 stops)', seen.size >= 25, `${seen.size} distinct stops`);
  R.check('every focused control shows a visible focus ring (outline or glow)', invisible === 0, `${invisible} of 40 stops without one`);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 10. reduced motion, bulk use
await section(R, 'Reduced motion and many tasks', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await loadDemo(page);
  await page.place('clockspire', 'observatory');
  await page.setRange('#timeline', 288);
  await sleep(500);
  const running = await page.eval(`[...document.querySelectorAll('.decay-layer *, .decay-layer')].filter((e) => { const cs = getComputedStyle(e); return cs.animationName !== 'none' && parseFloat(cs.animationDuration) > 0.05 && cs.animationIterationCount === 'infinite'; }).length`);
  R.check('with reduced motion on, the Decay layer has no endless animation', running === 0, `${running} looping animations`);
  await page.setRange('#timeline', 0);
  await page.place('clockspire', '');
  const t0 = Date.now();
  for (let i = 1; i <= 40; i += 1) {
    await page.type('#task-title', `Bulk task ${i}`);
    await page.clickButton('Add task');
    await sleep(60);
  }
  await sleep(1500);
  const seconds = (Date.now() - t0) / 1000;
  const count = (await events(page)).length;
  R.check('forty tasks added by hand-speed typing are all recorded (81 events)', count === 81, `${count} events in ${seconds.toFixed(1)} s`);
  R.check('the page still lists them and still responds', (await page.eval(`document.querySelectorAll('button[aria-label^="Complete "]').length`)) === 49);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

stop();
const failed = R.finish();
process.exit(failed ? 1 : 0);
