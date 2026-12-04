// Exploration tool: runs a list of steps in a real browser and prints what is on screen after each.
//   node apps/entropy-host/e2e/probe.mjs logs/kiroide-probe-steps.json   -> logs/kiroide-probe.txt
// Steps: {goto}, {loadDemo}, {click:"text"}, {sel:"css"}, {type:["css","text"]}, {select:["css","value"]},
// {place:["realm","segment"]}, {range:["css",value]}, {text:"css"}, {html:"css"}, {inv:true}, {wait:ms}, {open:true}, {key:"Tab"}.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ensureHost, HOST, INVENTORY_JS, launch, repo, sleep } from './lib/browser.mjs';

setTimeout(() => process.exit(2), 200_000);
const stepsFile = process.argv[2] ?? path.join(repo, 'logs', 'kiroide-probe-steps.json');
const steps = JSON.parse(readFileSync(stepsFile, 'utf8'));
const out = [];
const say = (s) => out.push(s);
const stop = await ensureHost();
const browser = await launch({ port: 9352, tag: 'probe' });
try {
  const page = await browser.newPage(`${HOST}/clockspire/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  for (const [n, step] of steps.entries()) {
    const label = `#${n} ${JSON.stringify(step)}`;
    try {
      if (step.goto) { await page.goto(`${HOST}${step.goto}`); await page.eval(`document.querySelector('#threshold-skip')?.click()`); say(`${label} -> ${await page.eval('location.pathname')}`); }
      else if (step.loadDemo) { await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`); say(`${label} -> ${await page.clickButton('Load Demo')}`); await sleep(900); }
      else if (step.click) { say(`${label} -> ${await page.clickButton(step.click)}`); await sleep(500); }
      else if (step.sel) { say(`${label} -> ${await page.click(step.sel)}`); await sleep(500); }
      else if (step.type) { await page.type(step.type[0], step.type[1]); say(`${label} -> typed`); await sleep(200); }
      else if (step.select) { await page.setSelect(step.select[0], step.select[1]); say(`${label} -> selected`); await sleep(400); }
      else if (step.place) { await page.place(step.place[0], step.place[1]); say(`${label} -> ${await page.eval('document.documentElement.dataset.place')}`); }
      else if (step.range) { say(`${label} -> ${await page.setRange(step.range[0], step.range[1])}`); await sleep(600); }
      else if (step.text) say(`${label} -> ${JSON.stringify(await page.text(step.text))}`);
      else if (step.html) say(`${label} -> ${(await page.eval(`document.querySelector(${JSON.stringify(step.html)})?.outerHTML ?? null`))?.slice(0, 1500)}`);
      else if (step.eval) say(`${label} -> ${JSON.stringify(await page.eval(step.eval))}`);
      else if (step.wait) await sleep(step.wait);
      else if (step.open) await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
      else if (step.key) { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: step.key, code: step.key }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: step.key, code: step.key }); await sleep(200); }
      else if (step.diff) {
        // what appeared (+) or disappeared (-) since the previous diff/inv, with real label text for fields
        const items = await page.eval(`(() => { const vis=(e)=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'; const lab=(e)=>{ const l=[...(e.labels||[])].map(x=>x.textContent.trim()).join(' '); return (e.getAttribute('aria-label')||l||e.textContent||e.value||e.getAttribute('placeholder')||'').trim().replace(/\\s+/g,' ').slice(0,80); }; return [...document.querySelectorAll('button,input,select,textarea,summary,[role=button],[role=radio],[role=dialog],dialog')].filter(vis).map(e=>({k:e.tagName.toLowerCase()+(e.type?'['+e.type+']':'')+(e.id?'#'+e.id:'')+(e.disabled?'(disabled)':''),n:lab(e)})); })()`);
        const keyOf = (i) => `${i.k} "${i.n}"`;
        const now = new Set(items.map(keyOf));
        const before = globalThis.__prev ?? new Set();
        const added = [...now].filter((k) => !before.has(k));
        const removed = [...before].filter((k) => !now.has(k));
        globalThis.__prev = now;
        say(`${label} -> +${added.length} -${removed.length}\n${added.slice(0, step.limit ?? 40).map((k) => `   + ${k}`).join('\n')}${removed.length ? `\n${removed.slice(0, 12).map((k) => `   - ${k}`).join('\n')}` : ''}`);
      } else if (step.inv) {
        const items = await page.eval(INVENTORY_JS);
        say(`${label} -> ${items.length} items:\n` + items.filter((i) => !/^(a)$/.test(i.tag)).slice(0, step.limit ?? 70).map((i) => `   ${i.tag}${i.id ? `#${i.id}` : ''}${i.disabled ? '(disabled)' : ''} "${i.name}"`).join('\n'));
      } else if (step.shot) { await page.shot(path.join(repo, 'logs', 'screens', step.shot)); say(`${label} -> saved`); }
      else if (step.msg) say(`${label} -> #message=${JSON.stringify(await page.text('#message'))} role=${await page.eval(`document.querySelector('#message')?.getAttribute('role')`)} class=${await page.eval(`document.querySelector('#message')?.className`)}`);
    } catch (e) {
      say(`${label} -> ERROR ${e.message}`);
    }
  }
  say(`\nuncaught errors: ${JSON.stringify(page.log.errors)}\nconsole errors: ${JSON.stringify(page.log.consoleErrors)}`);
} finally {
  await browser.close();
  stop();
  writeFileSync(path.join(repo, 'logs', 'kiroide-probe.txt'), out.join('\n'));
  process.exit(0);
}
