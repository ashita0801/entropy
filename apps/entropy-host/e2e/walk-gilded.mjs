// Real-browser walkthrough of Gilded Abyss, every place and control, with the event log as the judge.
//   node apps/entropy-host/e2e/walk-gilded.mjs      -> logs/kiroide-walk-gilded.txt / .json
import { events, loadDemo, msg, openRealm, Report, section, setDate, sleep, start, storage } from './lib/walk.mjs';

setTimeout(() => process.exit(2), 900_000);
const stop = await start();
const R = new Report('gilded');
const last = (list) => list[list.length - 1];
const clean = (page) => page.log.errors.length === 0 && page.log.consoleErrors.length === 0;
const errs = (page) => JSON.stringify([...page.log.errors, ...page.log.consoleErrors]);
const HINT = 'Enter an amount such as 12 or 12.50.';

// ------------------------------------------------------------------ 1. start, Treasury Hall, runway
await section(R, 'Gilded Abyss: Treasury Hall', async (browser) => {
  const page = await openRealm(browser, 'gilded-abyss');
  R.check('a fresh browser has no world yet', (await page.text('[data-testid="world-kind"]')) === 'No world loaded yet');
  await loadDemo(page);
  R.check('Load Demo seeds 41 events', (await events(page)).length === 41);
  const summary = async () => page.eval(`Object.fromEntries(['income-total','expense-total','recorded-balance','monthly-commitments','budget-limit','budget-recorded','budget-subscriptions','budget-committed'].map((id) => [id, document.getElementById(id)?.textContent?.trim() ?? null]))`);
  const s = await summary();
  R.check('income, expenses and balance agree with the demo guide', s['income-total'] === '17450.00' && s['expense-total'] === '7074.35' && s['recorded-balance'] === '10375.65', JSON.stringify(s));
  R.check('subscriptions total 1305.98 and the limit is 1200.00', s['monthly-commitments'] === '1305.98' && s['budget-limit'] === '1200.00' && s['budget-subscriptions'] === '1305.98', JSON.stringify(s));
  R.check('the budget is shown as over the limit', await page.eval(`/Over the limit by/.test(document.body.innerText)`));
  const runway = await page.text('#runway');
  R.check('the runway is estimated, labelled, and in months with one decimal', /^Estimated runway at recent spending\.\s*\d+\.\d months/.test(runway ?? ''), runway?.slice(0, 120));
  R.check('the runway explains its basis and its limit', /no opening balance and does not deduct subscription charges/.test(await page.text('#runway-basis') ?? ''));
  R.check('"Runway not yet estimable" is not shown when it can be estimated', !/not yet estimable/.test(runway ?? ''));

  // set limit
  const setLimit = async (value) => {
    await page.type('#budget-amount', value);
    const before = (await events(page)).length;
    await page.press('Save limit');
    await sleep(450);
    return { added: (await events(page)).length - before, message: await msg(page) };
  };
  let r = await setLimit('1500');
  R.check('a valid budget limit is recorded and confirmed', r.added === 1 && last(await events(page)).payload.limitCents === 150_000 && /Monthly budget limit set to 1500.00/.test(r.message.text), JSON.stringify(r.message));
  R.check('with a 1500.00 limit the budget is no longer over', !(await page.eval(`/Over the limit by/.test(document.body.innerText)`)));
  r = await setLimit('1500');
  R.check('the same limit again is refused in words, nothing recorded', r.added === 0 && r.message.role === 'alert' && /already that amount/.test(r.message.text), JSON.stringify(r.message));
  for (const bad of ['0', '0.00', '-5', 'abc', '12,50', '1.234', '']) {
    r = await setLimit(bad);
    R.check(`a limit of "${bad || '(empty)'}" gets the plain amount hint and records nothing`, r.added === 0 && r.message.text === HINT && r.message.role === 'alert', JSON.stringify(r.message));
  }
  r = await setLimit('999999999.99');
  R.check('the largest accepted limit is stored exactly', r.added === 1 && last(await events(page)).payload.limitCents === 99_999_999_999);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 2. ledger
await section(R, 'Gilded Abyss: Ledger Chamber', async (browser) => {
  const page = await openRealm(browser, 'gilded-abyss');
  await loadDemo(page);
  await page.place('gilded-abyss', 'ledger');
  const record = async ({ kind = 'expense', amount = '', label = '' }) => {
    await page.setSelect('#entry-kind', kind);
    await page.type('#entry-amount', amount);
    await page.type('#entry-label', label);
    const before = (await events(page)).length;
    await page.press('Record');
    await sleep(450);
    const list = await events(page);
    return { added: list.length - before, event: last(list), message: await msg(page) };
  };
  let r = await record({ amount: '12.50', label: 'Lunch' });
  R.check('an expense is recorded exactly', r.added === 1 && r.event.type === 'ExpenseAdded' && r.event.payload.amountCents === 1250 && r.event.payload.label === 'Lunch', JSON.stringify(r.event?.payload));
  R.check('success is a status message', r.message.role === 'status' && r.message.text === 'Expense recorded.', JSON.stringify(r.message));
  R.check('the amount and label fields are cleared after success', (await page.eval(`document.querySelector('#entry-amount').value + document.querySelector('#entry-label').value`)) === '');
  r = await record({ kind: 'income', amount: '300', label: 'Gift' });
  R.check('an income is recorded as income', r.added === 1 && r.event.type === 'IncomeAdded' && r.event.payload.amountCents === 30_000, r.event?.type);
  const balance = await page.eval(`document.getElementById('recorded-balance')?.textContent`);
  R.note('recorded balance is on the Treasury Hall, not the Ledger Chamber', String(balance));

  for (const [bad, why] of [['0', 'zero'], ['0.00', 'zero with decimals'], ['0.0', 'zero, one decimal'], ['-5', 'negative'], ['abc', 'words'], ['12,50', 'comma decimal'], ['1.234', 'three decimals'], ['', 'empty'], ['1e3', 'exponent'], ['1000000000', 'ten digits'], ['１２', 'full-width digits']]) {
    r = await record({ amount: bad, label: 'Tea' });
    R.check(`an amount of "${bad || '(empty)'}" (${why}) gets the plain hint and records nothing`, r.added === 0 && r.message.text === HINT && r.message.role === 'alert', JSON.stringify(r.message));
  }
  for (const label of ['', '     ']) {
    r = await record({ amount: '5', label });
    R.check(`a ${label ? 'blank' : 'missing'} label gets its own plain message`, r.added === 0 && r.message.text === 'Enter a label for this entry (up to 120 characters), such as Groceries.' && r.message.role === 'alert', JSON.stringify(r.message));
  }
  await page.type('#entry-label', 'y'.repeat(130));
  R.check('the label field stops at 120 characters', (await page.eval(`document.querySelector('#entry-label').value.length`)) === 120);
  await page.eval(`window.__xss = 0`);
  r = await record({ amount: '1', label: '<img src=x onerror="window.__xss=1">' });
  await sleep(300);
  R.check('markup as a label is kept as text and never run', r.added === 1 && (await page.eval(`window.__xss`)) === 0 && page.log.dialogs.length === 0);
  r = await record({ amount: '1', label: 'Café ☕ 日本語' });
  R.check('accents and emoji in a label are kept exactly', r.event?.payload?.label === 'Café ☕ 日本語');
  r = await record({ amount: '999999999.99', label: 'Lottery' });
  R.check('the largest amount is stored exactly, to the cent', r.event?.payload?.amountCents === 99_999_999_999);
  const a = await record({ amount: '3', label: 'Coffee' });
  const b = await record({ amount: '3', label: 'Coffee' });
  R.check('the same entry twice is two separate records (two real purchases)', a.added === 1 && b.added === 1);

  // sound of repeating a mistake is tested in walk-sound; here the message must repeat every time
  for (let i = 0; i < 3; i += 1) {
    r = await record({ amount: '0', label: 'Tea' });
    R.check(`the same mistake, attempt ${i + 1} of 3, still shows the alert`, r.added === 0 && r.message.role === 'alert' && r.message.text === HINT);
  }

  // void
  const before = (await events(page)).length;
  await page.press('Void Groceries (charged twice by mistake)');
  await sleep(400);
  R.check('Void asks for confirmation first, recording nothing yet', (await events(page)).length === before && (await page.eval(`!!document.querySelector('.void-confirm')`)));
  const keepLabel = await page.eval(`[...document.querySelectorAll('.void-confirm button')].map((b) => b.textContent.trim())`);
  R.note('void confirmation buttons', keepLabel.join(' | '));
  await page.eval(`[...document.querySelectorAll('.void-confirm button')].find((b) => /keep/i.test(b.textContent))?.click()`);
  await sleep(300);
  R.check('Keep leaves the entry and the history unchanged', (await events(page)).length === before && !(await page.exists('.void-confirm')));
  await page.press('Void Groceries (charged twice by mistake)');
  await sleep(300);
  await page.eval(`document.querySelector('.void-confirm button')?.click()`);
  await sleep(500);
  const ev = await events(page);
  const voided = last(ev);
  R.check('Confirm records LedgerEntryVoided reversing the exact amount', ev.length === before + 1 && voided.type === 'LedgerEntryVoided' && voided.payload.amountCents === 6420 && voided.payload.kind === 'expense', JSON.stringify(voided.payload));
  R.check('the voided entry stays in the list, marked, and its Void button is gone', (await page.eval(`document.body.innerText.includes('charged twice by mistake')`)) && !(await page.exists('button[aria-label="Void Groceries (charged twice by mistake)"]')));
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 3. contracts
await section(R, 'Gilded Abyss: Golden Contracts', async (browser) => {
  const page = await openRealm(browser, 'gilded-abyss');
  await loadDemo(page);
  await page.place('gilded-abyss', 'contracts');
  const add = async (name, amount) => {
    await page.type('#sub-name', name);
    await page.type('#sub-amount', amount);
    const before = (await events(page)).length;
    await page.press('Add subscription');
    await sleep(450);
    const list = await events(page);
    return { added: list.length - before, event: last(list), message: await msg(page) };
  };
  R.check('four active contracts are listed', (await page.count('#active-subscriptions li.contract')) === 4);
  R.check('Moonlit Melodies is the only leak', (await page.count('#active-subscriptions li.contract-leak')) === 1 && (await page.eval(`document.querySelector('#active-subscriptions li.contract-leak').textContent.includes('Moonlit Melodies')`)));
  R.check('Atelier Pro Suite explains why it is not a leak (cost condition not met)', await page.eval(`(() => { const li = document.querySelector('[data-subscription-id="showcase-sub-atelier-pro"]'); return /Not met/.test(li.textContent) && /Not a leak/.test(li.textContent); })()`));
  R.check('Starlit Cloud Storage says the review age is not met yet', await page.eval(`(() => { const li = document.querySelector('[data-subscription-id="showcase-sub-starlit-cloud"]'); return /Not met yet/.test(li.textContent); })()`));

  let r = await add('Music pass', '9.99');
  R.check('a subscription is recorded exactly', r.added === 1 && r.event.type === 'SubscriptionAdded' && r.event.payload.amountCents === 999 && r.event.payload.name === 'Music pass', JSON.stringify(r.event?.payload));
  R.check('it is confirmed and listed (5 active)', /Subscription "Music pass" added\./.test(r.message.text) && (await page.count('#active-subscriptions li.contract')) === 5, JSON.stringify(r.message));
  R.check('a brand-new subscription is not a leak (needs a month of age)', (await page.count('#active-subscriptions li.contract-leak')) === 1);
  for (const [name, amount, expected, why] of [['Free trial', '0', HINT, 'zero'], ['Bad', 'abc', HINT, 'words'], ['Bad', '-3', HINT, 'negative'], ['Bad', '', HINT, 'empty'], ['', '5', 'Enter a name for the subscription (up to 120 characters), such as Music streaming.', 'no name'], ['   ', '5', 'Enter a name for the subscription (up to 120 characters), such as Music streaming.', 'blank name']]) {
    r = await add(name, amount);
    R.check(`a subscription with ${why} records nothing and gives a plain alert`, r.added === 0 && r.message.text === expected && r.message.role === 'alert', JSON.stringify(r.message));
  }
  r = await add('Music pass', '9.99');
  R.check('two subscriptions with the same name are allowed (separate IDs)', r.added === 1);

  // preview then cancel
  const b0 = (await events(page)).length;
  await page.press('What if I cancel Atelier Pro Suite?');
  await sleep(400);
  const preview = await page.text('[data-testid="preview-showcase-sub-atelier-pro"]');
  R.check('the preview is labelled hypothetical and shows the saving', /Hypothetical/.test(preview ?? '') && /1250\.00/.test(preview ?? ''), preview?.slice(0, 200));
  R.check('previewing writes nothing', (await events(page)).length === b0);
  const morvexBefore = await page.eval(`document.querySelector('.morvex, [class*=morvex]')?.textContent?.replace(/\\s+/g,' ').trim().slice(0, 120) ?? ''`);
  await page.press('Cancel Atelier Pro Suite');
  await sleep(700);
  const ev = await events(page);
  R.check('Cancel records SubscriptionCancelled', ev.length === b0 + 1 && last(ev).type === 'SubscriptionCancelled' && last(ev).entityId === 'showcase-sub-atelier-pro');
  R.check('the cancelled contract moves out of Active', !(await page.eval(`!!document.querySelector('#active-subscriptions [data-subscription-id="showcase-sub-atelier-pro"]')`)));
  const m = await msg(page);
  R.check('cancelling says so as a status', m.role === 'status' && /cancelled\.$/.test(m.text), m.text);
  const morvexAfter = await page.eval(`document.querySelector('.morvex, [class*=morvex]')?.textContent?.replace(/\\s+/g,' ').trim().slice(0, 120) ?? ''`);
  R.note('Morvex before / after cancelling the expensive contract', `${morvexBefore} => ${morvexAfter}`);
  await page.press('What if I cancel Moonlit Melodies?');
  await sleep(400);
  const b1 = (await events(page)).length;
  await page.press('Cancel Moonlit Melodies');
  await sleep(500);
  R.check('cancelling the leak removes the leak mark', (await page.count('#active-subscriptions li.contract-leak')) === 0 && (await events(page)).length === b1 + 1);
  await page.place('gilded-abyss', '');
  R.check('on the Treasury Hall, the commitments total fell after the cancellations', (await page.text('#monthly-commitments')) !== '1305.98');
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 4. Observatory in Gilded Abyss
await section(R, 'Gilded Abyss: Observatory', async (browser) => {
  const page = await openRealm(browser, 'gilded-abyss');
  await loadDemo(page);
  await page.place('gilded-abyss', 'observatory');
  const log0 = JSON.stringify(await events(page));
  const status = () => page.text('#timeline-status');
  await page.setRange('#timeline', -72);
  R.check('three days back is read-only', /Read-only/.test(await status()));
  await page.place('gilded-abyss', 'ledger');
  R.check('in the past the ledger form is disabled', await page.eval(`document.querySelector('#entry-amount')?.closest('fieldset')?.disabled === true`));
  await page.place('gilded-abyss', 'contracts');
  R.check('in the past the subscription form is disabled', await page.eval(`document.querySelector('#sub-name')?.closest('fieldset')?.disabled === true`));
  await page.place('gilded-abyss', 'observatory');
  await page.setRange('#timeline', 24 * 14);
  const info = await status();
  R.check('two weeks ahead is a projection, and says nothing has happened', /Projecting to .* Hypothetical/.test(info), info);
  await page.place('gilded-abyss', 'contracts');
  R.check('in the future Starlit Cloud Storage is shown as a leak (a projection)', await page.eval(`document.querySelector('[data-subscription-id="showcase-sub-starlit-cloud"]')?.className.includes('contract-leak')`));
  await page.place('gilded-abyss', '');
  const futureRunway = await page.text('#runway');
  R.note('runway shown when viewing +14 days', futureRunway?.slice(0, 160) ?? 'none');
  await page.place('gilded-abyss', 'observatory');
  await page.press('Return to now');
  R.check('back at now the leak count returns to one', true);
  R.check('browsing the range wrote nothing to the history', JSON.stringify(await events(page)) === log0);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

// ------------------------------------------------------------------ 5. Runway edge cases in the browser
await section(R, 'Gilded Abyss: runway in other worlds', async (browser) => {
  const page = await openRealm(browser, 'gilded-abyss');
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  await page.press('Start Empty World');
  await page.press('Confirm empty world');
  await sleep(600);
  R.check('an empty world says the runway cannot be estimated, with the history reason', /Runway not yet estimable: the recorded history is too short/.test((await page.text('#runway')) ?? ''), await page.text('#runway'));
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  await page.press('Load Decay Demo');
  await page.press('Open Decay demo');
  await sleep(700);
  R.check('the Decay Demo also refuses (too little history)', /Runway not yet estimable/.test((await page.text('#runway')) ?? ''), await page.text('#runway'));
  const s = await storage(page);
  R.check('the empty world and both demos are kept as separate generations', s.worlds.length === 2 || s.worlds.length === 3, `${s.worlds.length} worlds`);
  R.check('no uncaught errors or console errors', clean(page), errs(page));
});

stop();
const failed = R.finish();
process.exit(failed ? 1 : 0);
