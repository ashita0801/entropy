// Timestamped sound log for one action, to see exactly what plays and when.
//   node apps/entropy-host/e2e/sound-probe.mjs  -> logs/kiroide-sound-probe.txt
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { ensureHost, launch, repo, sleep, HOST } from './lib/browser.mjs';

setTimeout(() => process.exit(2), 120_000);
await ensureHost();
const out = [];
const INIT = `
  try { localStorage.setItem('entropy.story.sound','on'); localStorage.setItem('entropy.prologue','1'); sessionStorage.setItem('entropy.story.seen', JSON.stringify(['opening','ledger','drifters','focus','observatory','ledger-resources','restraint','contracts','abyss','realms','final','ending'])); } catch (e) {}
  window.__sfx = []; window.__t0 = performance.now();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { try { window.__sfx.push(Math.round(performance.now() - window.__t0) + ':' + new URL(this.currentSrc || this.src, location.href).pathname.split('/').pop().replace('.mp3', '')); } catch (e) {} return play.apply(this, arguments); };
`;
const browser = await launch({ port: 9353, automation: false, tag: 'soundprobe' });
try {
  const page = await browser.newPage(`${HOST}/gilded-abyss/`, { init: INIT });
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  await page.press('Load Demo');
  await sleep(5000);
  for (const limit of ['1500', '1600', '1700']) {
    await page.eval(`window.__sfx = []; window.__t0 = performance.now()`);
    await page.type('#budget-amount', limit);
    await page.press('Save limit');
    await sleep(2500);
    out.push(`limit ${limit}: ${JSON.stringify(await page.eval('window.__sfx'))}  message=${await page.text('#message')}`);
  }
  out.push(`errors: ${JSON.stringify(page.log.errors)} console: ${JSON.stringify(page.log.consoleErrors)} bad: ${JSON.stringify(page.log.badResponses)}`);
} finally {
  await browser.close();
  writeFileSync(path.join(repo, 'logs', 'kiroide-sound-probe.txt'), out.join('\n'));
  process.exit(0);
}
