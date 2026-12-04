// Crawls every place of both realms in the Main Demo and lists every visible interactive element.
//   node apps/entropy-host/e2e/inventory.mjs      (ENTROPY_HOST defaults to http://127.0.0.1:4190)
// Writes logs/kiroide-inventory.json and logs/kiroide-inventory.txt. Read-only: presses nothing but Load Demo.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { ensureHost, HOST, INVENTORY_JS, launch, repo, sleep } from './lib/browser.mjs';

setTimeout(() => process.exit(2), 240_000);
const stop = await ensureHost();
const browser = await launch({ port: 9351, tag: 'inventory' });
const result = {};
try {
  const page = await browser.newPage(`${HOST}/clockspire/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(300);
  // World tools drawer, then Load Demo.
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  await sleep(300);
  await page.clickButton('Load Demo');
  await page.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`, 8000, 'Demo world');
  const realms = {
    clockspire: ['', 'archive', 'drifters', 'focus', 'observatory', 'final-chamber'],
    'gilded-abyss': ['', 'ledger', 'contracts', 'observatory'],
  };
  for (const [realm, places] of Object.entries(realms)) {
    await page.goto(`${HOST}/${realm}/`);
    await page.eval(`document.querySelector('#threshold-skip')?.click()`);
    for (const segment of places) {
      await page.place(realm, segment);
      await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
      await sleep(300);
      result[`${realm}/${segment}`] = { place: await page.eval('document.documentElement.dataset.place'), items: await page.eval(INVENTORY_JS) };
    }
  }
} finally {
  await browser.close();
  stop();
}
writeFileSync(path.join(repo, 'logs', 'kiroide-inventory.json'), JSON.stringify(result, null, 2));
const lines = [];
for (const [where, v] of Object.entries(result)) {
  lines.push(`\n### ${where}  (place: ${v.place}, ${v.items.length} items)`);
  for (const i of v.items) lines.push(`${i.tag}${i.type ? `[${i.type}]` : ''}${i.id ? `#${i.id}` : ''}${i.disabled ? ' (disabled)' : ''}  "${i.name}"${i.href ? `  -> ${i.href}` : ''}`);
}
writeFileSync(path.join(repo, 'logs', 'kiroide-inventory.txt'), lines.join('\n'));
console.log('inventory done');
process.exit(0);
