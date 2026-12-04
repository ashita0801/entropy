// Sound walkthrough. A normal (non-automation) browser with sound switched on; every audio play() the
// page attempts is recorded (file, order, count). It cannot judge how a sound *sounds*; it proves which
// sound is triggered by which action, how often, and that mute works. Rules come from soundCues.ts:
//   result note class "error" -> warning, "info" -> tap, otherwise by the note text (NOTE_CUES);
//   the same file is not replayed within 220 ms (gap); nothing sounds in the first 4 s after load.
//   node apps/entropy-host/e2e/walk-sound.mjs      -> logs/kiroide-walk-sound.txt / .json
import { HOST, openRealm, Report, section, sleep, start, loadDemo } from './lib/walk.mjs';

setTimeout(() => process.exit(2), 600_000);
const stop = await start();
const R = new Report('sound');

// ------------------------------------------------------------------ 0. the sound files exist
R.section = 'Sound files';
const FILES = ['stamp', 'correct', 'tick', 'whoosh', 'spell', 'bell', 'retrieve', 'paper', 'wings', 'glow', 'wind', 'quill', 'click', 'coins', 'chains', 'glass', 'warning', 'tap', 'giggles', 'snap', 'circle', 'folder', 'portal', 'whisper', 'raven', 'null_surge', 'breath_out'];
for (const f of FILES) {
  try {
    const res = await fetch(`${HOST}/story/audio/sfx/${f}.mp3`);
    const bytes = (await res.arrayBuffer()).byteLength;
    R.check(`sound file ${f}.mp3 is served (200, audio, not empty)`, res.status === 200 && /audio|mpeg|octet/.test(res.headers.get('content-type') ?? '') && bytes > 1000, `${res.status} ${res.headers.get('content-type')} ${bytes} bytes`);
  } catch (e) {
    R.check(`sound file ${f}.mp3 is served`, false, e.message);
  }
}

const INIT = `
  try {
    localStorage.setItem('entropy.story.sound', 'on');
    localStorage.setItem('entropy.prologue', '1');
    sessionStorage.setItem('entropy.story.seen', JSON.stringify(['opening','ledger','drifters','focus','observatory','ledger-resources','restraint','contracts','abyss','realms','final','ending']));
  } catch (e) {}
  window.__sfx = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    try { window.__sfx.push(new URL(this.currentSrc || this.src, location.href).pathname.split('/').pop().replace('.mp3', '')); } catch (e) {}
    return play.apply(this, arguments);
  };
`;
/** The sounds played since the last call (sfx only), then clears the list. */
const played = async (page, wait = 900) => {
  await sleep(wait);
  const list = await page.eval(`(() => { const l = window.__sfx.slice(); window.__sfx = []; return l; })()`);
  return list;
};
const count = (list, f) => list.filter((x) => x === f).length;

async function ready(browser, realm, path = '') {
  const page = await openRealm(browser, realm, path, { init: INIT });
  await loadDemo(page);
  await sleep(4600); // nothing sounds for what was already there in the first 4 seconds
  await played(page, 50);
  return page;
}

// ------------------------------------------------------------------ 1. Clockspire
await section(
  R,
  'Sound: Clockspire',
  async (browser) => {
    const page = await ready(browser, 'clockspire');
    R.check('the world is silent when nothing is done', (await played(page, 1500)).length === 0);
    const add = async (title) => {
      await page.type('#task-title', title);
      await page.press('Add task');
    };
    await add('Sound test one');
    R.check('creating a task plays the quill', count(await played(page), 'quill') >= 1);
    // the same mistake three times, one second apart
    for (let i = 1; i <= 3; i += 1) {
      await add('   ');
      const l = await played(page, 700);
      R.check(`blank title, attempt ${i} of 3: the warning sounds again`, count(l, 'warning') === 1, l.join(','));
    }
    // two mistakes within 100 ms: the 220 ms throttle by design lets one through
    await page.eval(`(() => { const f = document.querySelector('#new-task'); const t = document.querySelector('#task-title'); return true; })()`);
    await page.type('#task-title', '');
    await page.eval(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Add task'); b.click(); b.click(); return true; })()`);
    const burst = await played(page, 700);
    R.note('two refusals clicked within a few milliseconds', `warning played ${count(burst, 'warning')}x (a sound is not replayed within 220 ms by design)`);
    R.check('a burst of identical refusals never plays more than twice', count(burst, 'warning') <= 2, burst.join(','));
    // bill without date
    await page.type('#task-title', 'Bill');
    await page.type('#task-bill', '5');
    await page.press('Add task');
    R.check('a different refusal (bill without a date) also warns', count(await played(page), 'warning') === 1);
    await page.type('#task-bill', '');
    await page.type('#task-title', '');

    await page.eval(`document.querySelectorAll('details.task-more').forEach((d) => (d.open = true))`);
    await page.press('Postpone Draft the Blog Post');
    R.check('Postpone plays the tick (and a soft whoosh)', count(await played(page), 'tick') >= 1);
    await page.press('Postpone Draft the Blog Post');
    R.check('Postpone a second time plays again', count(await played(page), 'tick') >= 1);
    await page.press('Postpone Draft the Blog Post');
    R.check('Postpone a third time plays again', count(await played(page), 'tick') >= 1);
    await page.press('Complete Water the Herb Garden');
    const done = await played(page);
    R.check('Complete plays the stamp', count(done, 'stamp') >= 1, done.join(','));
    await page.eval(`document.querySelectorAll('details.task-more').forEach((d) => (d.open = true))`);
    await page.press('Rename Book the Train Tickets');
    await page.type('input[aria-label="New title for Book the Train Tickets"]', 'Night train');
    await page.press('Save title');
    R.check('Rename plays the quill', count(await played(page), 'quill') >= 1);
    await page.eval(`document.querySelectorAll('details.task-more').forEach((d) => (d.open = true))`);
    await page.press('Release Learn Watercolour Basics');
    R.check('Release plays the glow', count(await played(page), 'glow') >= 1);
    await page.eval(`document.querySelectorAll('details.task-more').forEach((d) => (d.open = true))`);
    await page.press('Reschedule Plan the Garden Workshop');
    await page.eval(`(() => { const e = document.querySelector('input[aria-label="New due date for Plan the Garden Workshop"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '2027-02-02'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await page.press('Save date');
    R.check('Reschedule plays the paper sound', count(await played(page), 'paper') >= 1);

    await page.place('clockspire', 'focus');
    await page.press('Start focus');
    R.check('starting a focus session rings the bell', count(await played(page), 'bell') >= 1);
    await page.press('Pause');
    R.check('pausing plays the click', count(await played(page), 'click') >= 1);
    await page.press('Resume');
    R.check('resuming plays the click', count(await played(page), 'click') >= 1);
    await page.press('End session');
    R.check('ending the session rings the bell', count(await played(page), 'bell') >= 1);
    await page.press('Postpone Pay the Electricity Bill by one day');
    R.check('the Candle postpone plays the tick', count(await played(page), 'tick') >= 1);

    // observatory slider
    await page.place('clockspire', 'observatory');
    await played(page, 100);
    await page.setRange('#timeline', 24);
    const slide1 = await played(page, 600);
    await sleep(300);
    await page.setRange('#timeline', 48);
    const slide2 = await played(page, 600);
    R.check('moving the Observatory slider plays a soft tick each time', count(slide1, 'tick') >= 1 && count(slide2, 'tick') >= 1, `${slide1.join(',')} | ${slide2.join(',')}`);
    R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
  },
  { automation: false, tag: 'sound' },
);

// ------------------------------------------------------------------ 2. Gilded Abyss
await section(
  R,
  'Sound: Gilded Abyss',
  async (browser) => {
    const page = await ready(browser, 'gilded-abyss');
    await page.place('gilded-abyss', 'ledger');
    await played(page, 100);
    const record = async (amount, label, kind = 'expense') => {
      await page.setSelect('#entry-kind', kind);
      await page.type('#entry-amount', amount);
      await page.type('#entry-label', label);
      await page.press('Record');
    };
    for (const [n, word] of [[1, 'an expense'], [2, 'a second expense'], [3, 'a third expense']]) {
      await record('4', `Coffee ${n}`);
      const l = await played(page, 1200);
      const m = await page.eval(`({ t: document.querySelector('#message')?.textContent, n: document.querySelector('#message')?.getAttribute('data-note') })`);
      R.check(`recording ${word} plays the coins`, count(l, 'coins') >= 1, `played: [${l.join(',')}]  message: ${m.t} (note ${m.n})`);
    }
    await record('9', 'Pay', 'income');
    const incomeSound = await played(page, 2000);
    R.check('recording an income plays the coins', count(incomeSound, 'coins') >= 1, `played: [${incomeSound.join(',')}]  message: ${await page.text('#message')}`);
    for (let i = 1; i <= 3; i += 1) {
      await record('0', 'Zero');
      R.check(`a zero amount, attempt ${i} of 3: the warning sounds again`, count(await played(page, 700), 'warning') === 1);
    }
    await record('abc', 'Words');
    R.check('a non-number amount warns', count(await played(page), 'warning') === 1);
    await record('5', '   ');
    R.check('a blank label warns', count(await played(page), 'warning') === 1);
    await page.press('Void Groceries (charged twice by mistake)');
    await sleep(300);
    await page.eval(`document.querySelector('.void-confirm button')?.click()`);
    R.check('confirming a void plays the paper sound', count(await played(page), 'paper') >= 1);

    await page.place('gilded-abyss', 'contracts');
    await played(page, 100);
    await page.type('#sub-name', 'Sound sub');
    await page.type('#sub-amount', '3');
    await page.press('Add subscription');
    const sub = await played(page);
    R.check('adding a subscription plays paper and coins', count(sub, 'paper') >= 1 && count(sub, 'coins') >= 1, sub.join(','));
    await page.type('#sub-name', '');
    await page.type('#sub-amount', '3');
    await page.press('Add subscription');
    R.check('a subscription with no name warns', count(await played(page), 'warning') === 1);
    await page.press('Cancel Atelier Pro Suite');
    const cancelled = await played(page);
    R.check('cancelling a subscription plays chains and glass', count(cancelled, 'chains') >= 1 && count(cancelled, 'glass') >= 1, cancelled.join(','));

    await page.place('gilded-abyss', '');
    await played(page, 100);
    await page.type('#budget-amount', '1500');
    await page.press('Save limit');
    const limit = await played(page, 1500);
    const lm = await page.eval(`document.querySelector('#message')?.textContent`);
    R.check('saving a budget limit plays the stamp and coins', count(limit, 'stamp') >= 1 && count(limit, 'coins') >= 1, `played: [${limit.join(',')}]  message: ${lm}`);
    await page.type('#budget-amount', '1500');
    await page.press('Save limit');
    R.check('saving the same limit again warns (a refusal)', count(await played(page), 'warning') === 1);
    await page.type('#budget-amount', '0');
    await page.press('Save limit');
    R.check('a zero limit warns', count(await played(page), 'warning') === 1);
    R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
  },
  { automation: false, tag: 'sound' },
);

// ------------------------------------------------------------------ 3. mute
await section(
  R,
  'Sound: mute and unmute',
  async (browser) => {
    const page = await ready(browser, 'clockspire');
    const add = async (title) => {
      await page.type('#task-title', title);
      await page.press('Add task');
    };
    await add('Before mute');
    R.check('with sound on, an action makes a sound', (await played(page)).length > 0);
    const hasMute = await page.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Mute')`);
    R.check('a Mute button is shown while sound is on', hasMute);
    if (hasMute) {
      await page.press('Mute');
      await sleep(300);
      R.check('Mute is remembered (entropy.story.sound = off)', (await page.eval(`localStorage.getItem('entropy.story.sound')`)) === 'off');
      await played(page, 100);
      await add('After mute');
      await add('   ');
      R.check('while muted, a success and a refusal make no sound at all', (await played(page, 900)).length === 0);
      R.check('the button now offers "Enable sound"', await page.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Enable sound')`));
      await page.press('Enable sound');
      await sleep(300);
      await add('After unmute');
      R.check('after Enable sound, actions make sound again', (await played(page, 900)).length > 0);
    }
  },
  { automation: false, tag: 'sound' },
);

stop();
const failed = R.finish();
process.exit(failed ? 1 : 0);
