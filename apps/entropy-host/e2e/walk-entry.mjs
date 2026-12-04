// The entry page ("/") and the story player ("/story/"): they load, link correctly, and raise no errors.
//   node apps/entropy-host/e2e/walk-entry.mjs      -> logs/kiroide-walk-entry.txt / .json
import { HOST, Report, section, sleep, start } from './lib/walk.mjs';

setTimeout(() => process.exit(2), 300_000);
const stop = await start();
const R = new Report('entry');
const clean = (page) => page.log.errors.length === 0 && page.log.consoleErrors.length === 0;
const errs = (page) => JSON.stringify([...page.log.errors, ...page.log.consoleErrors]);

await section(R, 'Entry page', async (browser) => {
  const page = await browser.newPage(`${HOST}/`);
  await sleep(1200);
  const info = await page.eval(`(() => ({
    title: document.title,
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ text: a.textContent.trim().replace(/\\s+/g, ' ').slice(0, 50), href: a.getAttribute('href') })),
    buttons: [...document.querySelectorAll('button')].map((b) => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 50)),
    imgsNoAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
    brokenImgs: [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src')),
    scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
  }))()`);
  R.check('the entry page has a title and a heading', info.title.length > 3 && info.h1.length >= 1, `${info.title} | ${info.h1.join(' / ')}`);
  R.check('it links to both realms', info.links.some((l) => /\/clockspire\/?$/.test(l.href)) && info.links.some((l) => /\/gilded-abyss\/?$/.test(l.href)), JSON.stringify(info.links.slice(0, 6)));
  R.check('every image has alt text, and none is broken', info.imgsNoAlt === 0 && info.brokenImgs.length === 0, `no alt: ${info.imgsNoAlt}; broken: ${info.brokenImgs.join(', ') || 'none'}`);
  R.check('the page does not scroll sideways at 1280px', info.scrollW <= info.innerW + 1);
  R.note('links and buttons on the entry page', `${JSON.stringify(info.links.map((l) => l.text + ' -> ' + l.href))} | buttons: ${info.buttons.join(' | ')}`);
  for (const target of ['/clockspire/', '/gilded-abyss/']) {
    await page.goto(`${HOST}/`);
    const clicked = await page.eval(`(() => { const a = [...document.querySelectorAll('a[href]')].find((x) => x.getAttribute('href').replace(/\\/$/, '') === ${JSON.stringify(target.replace(/\/$/, ''))}); if (!a) return false; a.click(); return true; })()`);
    // The door plays its entering animation before it navigates; wait for the address to change (up to 8 s).
    let at = '/';
    for (let i = 0; i < 40 && !at.startsWith(target); i += 1) {
      await sleep(200);
      at = await page.eval(`location.pathname`).catch(() => '/');
    }
    R.check(`clicking the ${target} door opens that realm`, clicked && at.startsWith(target), at);
  }
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

await section(R, 'Story player', async (browser) => {
  const page = await browser.newPage(`${HOST}/story/index.html`);
  await sleep(2500);
  const ok = await page.eval(`({ title: document.title, text: document.body.innerText.slice(0, 160).replace(/\\s+/g, ' '), buttons: [...document.querySelectorAll('button')].map((b) => b.textContent.trim()).slice(0, 8) })`);
  R.check('the story player page opens with a title', ok.title.length > 2, JSON.stringify(ok));
  const bad = [...new Set(page.log.badResponses)];
  R.note('failed requests while the story player opened', bad.length ? bad.slice(0, 8).join(' | ') : 'none');
  R.check('the story player raises no uncaught errors', page.log.errors.length === 0, JSON.stringify(page.log.errors));
  const scene = await browser.newPage(`${HOST}/story/index.html?present&autostart&scene=s04&until=s04&return=/clockspire/&skip=/clockspire/`);
  await sleep(3500);
  R.check('a single scene opens through the way the app launches films, without errors', scene.log.errors.length === 0, JSON.stringify(scene.log.errors));
  R.note('failed requests for a single scene', [...new Set(scene.log.badResponses)].slice(0, 8).join(' | ') || 'none');
});

stop();
const failed = R.finish();
process.exit(failed ? 1 : 0);
