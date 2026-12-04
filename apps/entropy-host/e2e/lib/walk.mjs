// Recorder and helpers for the walkthrough scripts (walk-*.mjs). Each section runs in its own fresh
// browser profile, so sections cannot depend on each other's leftovers.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ensureHost, HOST, launch, repo, sleep } from './browser.mjs';

export { HOST, repo, sleep };
export const DAY = 24 * 3_600_000;

export class Report {
  constructor(name) {
    this.name = name;
    this.rows = [];
    this.section = '';
  }
  check(name, pass, note = '') {
    this.rows.push({ section: this.section, name, pass: !!pass, note: String(note ?? '') });
    console.log(`${pass ? 'PASS' : 'FAIL'}  [${this.section}] ${name}${note ? `  (${String(note).slice(0, 220)})` : ''}`);
    return !!pass;
  }
  /** An observation that is not a pass/fail (for the report only). */
  note(name, note) {
    this.rows.push({ section: this.section, name, pass: null, note: String(note) });
    console.log(`NOTE  [${this.section}] ${name}  (${String(note).slice(0, 220)})`);
  }
  finish() {
    const passed = this.rows.filter((r) => r.pass === true).length;
    const failed = this.rows.filter((r) => r.pass === false).length;
    mkdirSync(path.join(repo, 'logs'), { recursive: true });
    writeFileSync(path.join(repo, 'logs', `kiroide-walk-${this.name}.json`), JSON.stringify({ passed, failed, rows: this.rows }, null, 2));
    const lines = this.rows.map((r) => `${r.pass === true ? 'PASS' : r.pass === false ? 'FAIL' : 'NOTE'}  [${r.section}] ${r.name}${r.note ? `  (${r.note.slice(0, 300)})` : ''}`);
    writeFileSync(path.join(repo, 'logs', `kiroide-walk-${this.name}.txt`), `${lines.join('\n')}\n\n${passed} passed, ${failed} failed\n`);
    console.log(`\n${this.name}: ${passed} passed, ${failed} failed`);
    return failed;
  }
}

let nextPort = 9360;
/** Runs one section in a fresh browser. A thrown error is recorded as a failure, never stops the run. */
export async function section(report, title, fn, options = {}) {
  report.section = title;
  const browser = await launch({ port: nextPort++, tag: 'walk', ...options });
  try {
    await fn(browser);
  } catch (error) {
    report.check('section ran to the end', false, error?.message ?? error);
  } finally {
    await browser.close();
  }
}

export async function start() {
  return ensureHost();
}

/** Opens a realm, skips the welcome card. */
export async function openRealm(browser, realm, path = '', opts) {
  const page = await browser.newPage(`${HOST}/${realm}/${path}`, opts);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await sleep(300);
  return page;
}

export async function loadDemo(page) {
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  await sleep(150);
  await page.press('Load Demo');
  await page.waitFor(`document.querySelector('[data-testid="world-kind"]')?.textContent === 'Demo world'`, 8000, 'Demo world');
  await sleep(500);
}

/** The authoritative stored data: active pointer, every generation and the active generation's events. */
export function storage(page) {
  return page.eval(`new Promise((resolve, reject) => {
    const open = indexedDB.open('entropy-world');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(['meta', 'worlds', 'events'], 'readonly');
      const out = {};
      tx.objectStore('meta').get('active').onsuccess = (e) => { out.active = e.target.result; };
      tx.objectStore('worlds').getAll().onsuccess = (e) => { out.worlds = e.target.result; };
      tx.objectStore('events').getAll().onsuccess = (e) => { out.all = e.target.result; };
      tx.oncomplete = () => {
        db.close();
        out.events = (out.all || []).filter((r) => r.generationId === out.active?.generationId).sort((a, b) => a.seq - b.seq).map((r) => r.event);
        delete out.all;
        resolve(out);
      };
    };
  })`);
}
export const events = async (page) => (await storage(page)).events;
export const msg = (page) => page.eval(`({ text: document.querySelector('#message')?.textContent?.trim() ?? '', role: document.querySelector('#message')?.getAttribute('role') ?? '', cls: document.querySelector('#message')?.className ?? '' })`);
export const sanctumTasks = (page) =>
  page.eval(`[...document.querySelectorAll('button[aria-label^="Complete "]')].filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label').slice(9))`);

/** Sets a date input the way a visitor's pick would (React-compatible). */
export function setDate(page, selector, value) {
  return page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return e.value; })()`);
}
