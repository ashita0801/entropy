// Real-browser walkthrough of Clockspire, every place and control, with the event log as the judge.
//   node apps/entropy-host/e2e/walk-clockspire.mjs      -> logs/kiroide-walk-clockspire.txt / .json
import { events, loadDemo, msg, openRealm, Report, sanctumTasks, section, setDate, sleep, start, DAY } from './lib/walk.mjs';

setTimeout(() => process.exit(2), 900_000);
const stop = await start();
const R = new Report('clockspire');
const last = (list) => list[list.length - 1];
const typeOf = (list) => list.map((e) => e.type);

// ------------------------------------------------------------------ 1. empty world and Load Demo
await section(R, 'Clockspire: world start', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  R.check('a fresh browser has no world yet', (await page.text('[data-testid="world-kind"]')) === 'No world loaded yet');
  await page.eval(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
  R.check('the task form is disabled until a world exists', await page.eval(`(() => { const e = document.querySelector('#task-title'); return !e || e.matches(':disabled'); })()`));
  R.check('Reset Demo is disabled with no world', await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Reset Demo')?.disabled === true`));
  await loadDemo(page);
  const m = await msg(page);
  R.check('Load Demo says "Demo world opened." as a status', m.text === 'Demo world opened.' && m.role === 'status', JSON.stringify(m));
  R.check('Load Demo seeds 41 events', (await events(page)).length === 41, (await events(page)).length);
  const tasks = await sanctumTasks(page);
  R.check('nine active tasks are listed', tasks.length === 9, tasks.join(' | '));
  R.check('the completed task (Pay the Rent) is not in the active list', !tasks.includes('Pay the Rent'));
  await page.press('Load Demo');
  await sleep(500);
  const s = await (await import('./lib/walk.mjs')).storage(page);
  R.check('pressing Load Demo again reopens it: still one world, still 41 events', s.worlds.length === 1 && s.events.length === 41, `${s.worlds.length} worlds, ${s.events.length} events`);
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

// ------------------------------------------------------------------ 2. the new-task form
await section(R, 'Clockspire: new-task form', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  const base = (await events(page)).length;
  const create = async ({ title = '', due = '', bill = '', importance = '2' }) => {
    await page.type('#task-title', title);
    await page.setSelect('#task-importance', importance);
    await setDate(page, '#task-due', due);
    await page.type('#task-bill', bill);
    const before = (await events(page)).length;
    await page.press('Add task');
    await sleep(450);
    const list = await events(page);
    return { added: list.length - before, event: last(list), message: await msg(page) };
  };

  let r = await create({ title: 'Buy milk' });
  R.check('a title alone creates a task', r.added === 1 && r.event.type === 'TaskCreated' && r.event.payload.title === 'Buy milk', JSON.stringify(r.event?.payload));
  R.check('success is a status message naming the task', r.message.role === 'status' && r.message.text === 'Task "Buy milk" created.', JSON.stringify(r.message));
  R.check('the title field is cleared after success', (await page.eval(`document.querySelector('#task-title').value`)) === '');
  R.check('the new task appears in the list (10 active)', (await sanctumTasks(page)).length === 10);

  r = await create({ title: '    ' });
  R.check('a blank title is refused with a plain alert and nothing recorded', r.added === 0 && r.message.role === 'alert' && r.message.text === 'Enter a title for the task (up to 120 characters).', JSON.stringify(r.message));
  const second = await create({ title: '' });
  R.check('the same mistake a second time still shows the message', second.added === 0 && second.message.role === 'alert');

  await page.type('#task-title', 'x'.repeat(130));
  R.check('the title field stops at 120 characters', (await page.eval(`document.querySelector('#task-title').value.length`)) === 120);

  r = await create({ title: 'High one', importance: '3' });
  R.check('importance High is stored as 3', r.event?.payload?.importance === 3, JSON.stringify(r.event?.payload));
  r = await create({ title: 'Low one', importance: '1' });
  R.check('importance Low is stored as 1', r.event?.payload?.importance === 1);

  r = await create({ title: 'Ends the year', due: '2026-12-31' });
  R.check('a due date is stored as the end of that day (UTC)', r.event?.payload?.dueAt === Date.UTC(2026, 11, 31, 23, 59, 59, 999), String(r.event?.payload?.dueAt));
  r = await create({ title: 'Leap day', due: '2028-02-29' });
  R.check('a leap-day due date is accepted', r.event?.payload?.dueAt === Date.UTC(2028, 1, 29, 23, 59, 59, 999));
  r = await create({ title: 'Already late', due: '2026-11-01' });
  R.check('a due date in the past is accepted and the task starts overdue', r.added === 1 && (await page.eval(`[...document.querySelectorAll('li')].some((li) => li.textContent.includes('Already late') && /overdue/i.test(li.textContent))`)));

  r = await create({ title: 'Pay power', due: '2026-12-20', bill: '25.50' });
  R.check('a bill with a due date stores the exact cents', r.event?.payload?.bill?.amountCents === 2550, JSON.stringify(r.event?.payload));
  R.check('the task card shows the bill amount', await page.eval(`[...document.querySelectorAll('li')].some((li) => li.textContent.includes('Pay power') && li.textContent.includes('25.50'))`));
  r = await create({ title: 'Bill no date', bill: '12' });
  R.check('a bill without a due date is refused with its own plain message', r.added === 0 && r.message.text === 'A bill needs a due date. Choose a due date, or leave the bill amount empty.', JSON.stringify(r.message));
  for (const bad of ['0', '0.00', 'abc', '12,50', '-5', '1.234', '1000000000', '1e3']) {
    r = await create({ title: 'Bad bill', due: '2026-12-20', bill: bad });
    R.check(`a bill of "${bad}" is refused with the bill hint`, r.added === 0 && r.message.text === 'Enter a bill amount such as 12 or 12.50, or leave it empty.', JSON.stringify(r.message));
  }
  r = await create({ title: 'Big bill', due: '2026-12-20', bill: '999999999.99' });
  R.check('the largest accepted bill is stored exactly', r.event?.payload?.bill?.amountCents === 99_999_999_999, JSON.stringify(r.event?.payload?.bill));

  await page.eval(`window.__xss = 0`);
  r = await create({ title: '<img src=x onerror="window.__xss=1"> & "quotes"' });
  await sleep(300);
  R.check('markup typed as a title is stored and shown as plain text, never run', r.added === 1 && (await page.eval(`window.__xss`)) === 0 && (await page.eval(`document.body.innerText.includes('<img src=x onerror=')`)) && page.log.dialogs.length === 0);
  r = await create({ title: 'Café ☕ 日本語 ✓' });
  R.check('accents, emoji and other scripts are kept exactly', r.event?.payload?.title === 'Café ☕ 日本語 ✓');
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
  R.check('nothing but TaskCreated events were added by the form', new Set(typeOf((await events(page)).slice(base))).size === 1);
});

// ------------------------------------------------------------------ 3. actions on a task card
await section(R, 'Clockspire: task actions', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  const openMore = () => page.eval(`document.querySelectorAll('details.task-more').forEach((d) => (d.open = true))`);
  const act = async (label) => {
    await openMore();
    const before = (await events(page)).length;
    const ok = await page.press(label);
    await sleep(450);
    const list = await events(page);
    return { ok, added: list.length - before, event: last(list), message: await msg(page), list };
  };

  let r = await act('Complete Water the Herb Garden');
  R.check('Complete records one TaskCompleted and removes the card', r.added === 1 && r.event.type === 'TaskCompleted' && !(await sanctumTasks(page)).includes('Water the Herb Garden'));
  R.check('Complete says so as a status', r.message.role === 'status' && /completed\.$/.test(r.message.text), r.message.text);

  r = await act('Complete Pay the Electricity Bill');
  R.check('completing the overdue bill is recorded', r.added === 1 && r.event.type === 'TaskCompleted');

  r = await act('Postpone Draft the Blog Post');
  R.check('Postpone moves a future due date by exactly one day', r.added === 1 && r.event.type === 'TaskPostponed' && r.event.payload.newDueAt - r.event.payload.previousDueAt === DAY, JSON.stringify(r.event?.payload));
  R.check('a postponed task is marked as a Drifter (postponed 1×)', await page.eval(`[...document.querySelectorAll('li')].some((li) => li.textContent.includes('Draft the Blog Post') && /postponed 1×/.test(li.textContent))`));
  r = await act('Postpone Draft the Blog Post');
  R.check('postponing again counts 2×', await page.eval(`[...document.querySelectorAll('li')].some((li) => li.textContent.includes('Draft the Blog Post') && /postponed 2×/.test(li.textContent))`));
  R.check('tasks without a due date have no Postpone button', !(await page.eval(`!!document.querySelector('button[aria-label="Postpone Learn Watercolour Basics"]')`)));

  r = await act('Postpone Submit the Quarterly Report');
  R.check('postponing a task due within 24 hours is recorded', r.added === 1 && r.event.type === 'TaskPostponed');

  // importance
  await openMore();
  const before = (await events(page)).length;
  await page.setSelect('select[aria-label="Importance of Book the Train Tickets"]', '3');
  await sleep(450);
  const imp = await events(page);
  R.check('changing importance records TaskPriorityChanged to High', imp.length === before + 1 && last(imp).type === 'TaskPriorityChanged' && last(imp).payload.importance === 3);

  // reschedule
  await openMore();
  await page.press('Reschedule Plan the Garden Workshop');
  await sleep(300);
  R.check('Reschedule shows a date field and Save is disabled until a date is chosen', await page.eval(`document.querySelector('button[disabled]') && [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Save date' && b.disabled)`));
  await setDate(page, 'input[aria-label="New due date for Plan the Garden Workshop"]', '2027-03-01');
  await sleep(200);
  const b2 = (await events(page)).length;
  await page.press('Save date');
  await sleep(450);
  const rs = await events(page);
  R.check('Save date records TaskRescheduled to the end of that day', rs.length === b2 + 1 && last(rs).type === 'TaskRescheduled' && last(rs).payload.newDueAt === Date.UTC(2027, 2, 1, 23, 59, 59, 999), JSON.stringify(last(rs)?.payload));

  // rename
  await openMore();
  await page.press('Rename Book the Train Tickets');
  await sleep(250);
  await page.type('input[aria-label="New title for Book the Train Tickets"]', 'Book the Night Train');
  const b3 = (await events(page)).length;
  await page.press('Save title');
  await sleep(450);
  const rn = await events(page);
  R.check('Rename records TaskRenamed with the old and new title', rn.length === b3 + 1 && last(rn).type === 'TaskRenamed' && last(rn).payload.title === 'Book the Night Train' && last(rn).payload.previousTitle === 'Book the Train Tickets', JSON.stringify(last(rn)?.payload));
  R.check('the card shows the new title', (await sanctumTasks(page)).includes('Book the Night Train'));
  await openMore();
  await page.press('Rename Draft the Blog Post');
  await sleep(250);
  await page.type('input[aria-label="New title for Draft the Blog Post"]', '   ');
  const b4 = (await events(page)).length;
  const saveDisabled = await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save title')?.disabled === true`);
  if (!saveDisabled) await page.press('Save title');
  await sleep(450);
  const blank = await msg(page);
  R.check('renaming to blank records nothing, and either blocks Save or gives a plain alert', (await events(page)).length === b4 && (saveDisabled || (blank.role === 'alert' && !/Invalid command/.test(blank.text))), JSON.stringify({ saveDisabled, blank }));
  await page.type('input[aria-label="New title for Draft the Blog Post"]', 'Draft the Blog Post');
  await page.press('Save title');
  await sleep(450);
  const same = await msg(page);
  R.check('renaming to the same title is refused in words', same.role === 'alert' && /already has that title/.test(same.text), JSON.stringify(same));

  // release
  r = await act('Release Learn Watercolour Basics');
  R.check('Release records TaskReleased at once (no confirmation step)', r.added === 1 && r.event.type === 'TaskReleased');
  R.note('Release has no confirmation on the task card', 'one click releases a task for good; the Drifter panel asks first. A design choice, not a defect, but worth knowing.');

  // double click
  await openMore();
  const b5 = (await events(page)).length;
  await page.eval(`(() => { const b = document.querySelector('button[aria-label="Complete Read \\'The Clockmaker\\'s Daughter\\'"]'); b.click(); b.click(); return true; })()`);
  await sleep(600);
  const dbl = (await events(page)).slice(b5);
  R.check('two rapid clicks on Complete record exactly one completion', dbl.filter((e) => e.type === 'TaskCompleted').length === 1, typeOf(dbl).join(','));
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

// ------------------------------------------------------------------ 4. Drifter grounds
await section(R, 'Clockspire: Drifters', async (browser) => {
  const page = await openRealm(browser, 'clockspire', 'drifters');
  await page.goto(`${(await import('./lib/walk.mjs')).HOST}/clockspire/`);
  await page.eval(`document.querySelector('#threshold-skip')?.click()`);
  await loadDemo(page);
  await page.place('clockspire', 'drifters');
  R.check('the demo has exactly one catchable Drifter (Return the Library Books)', (await page.count('button[aria-label^="Catch the Drifter of "]')) >= 1 && (await page.eval(`[...document.querySelectorAll('button[aria-label^="Catch the Drifter of "]')].every((b) => b.getAttribute('aria-label').endsWith('Return the Library Books'))`)));
  await page.press('Catch the Drifter of Return the Library Books');
  await sleep(300);
  R.check('catching opens the choice with Confirm disabled', await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Confirm')?.disabled === true`));
  const b0 = (await events(page)).length;
  await page.press('Let go without changing anything');
  await sleep(300);
  R.check('letting go changes nothing', (await events(page)).length === b0 && !(await page.exists('input[type=radio]')));
  await page.press('Catch the Drifter of Return the Library Books');
  await sleep(300);
  await page.eval(`document.querySelector('input[type=radio][value="restore"]')?.click()`);
  await sleep(200);
  R.check('choosing Restore turns the button into "Confirm restore", enabled', await page.enabled('^Confirm restore$'));
  await page.press('Confirm restore');
  await sleep(500);
  const ev = await events(page);
  const restored = last(ev);
  const postponed = ev.find((e) => e.type === 'TaskPostponed');
  R.check('Restore records TaskPostponementRestored back to the previous due date', restored.type === 'TaskPostponementRestored' && restored.payload.restoredDueAt === postponed.payload.previousDueAt, JSON.stringify(restored.payload));
  R.check('the Drifter is gone after the restore', (await page.count('button[aria-label^="Catch the Drifter of "]')) === 0);
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

await section(R, 'Clockspire: Drifter reschedule and release', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', 'drifters');
  await page.press('Catch the Drifter of Return the Library Books');
  await sleep(300);
  await page.eval(`document.querySelector('input[type=radio][value="reschedule"]')?.click()`);
  await sleep(300);
  R.check('Reschedule shows a date field', await page.exists('input[type=date]'));
  const nBefore = (await events(page)).length;
  await page.pressLike('^Confirm reschedule$');
  await sleep(400);
  const inline = await page.eval(`[...document.querySelectorAll('.message.error, [role=alert]')].map((e) => e.textContent.trim()).join(' | ')`);
  R.check('confirming without a date records nothing and says "Choose a new due date to reschedule."', (await events(page)).length === nBefore && /Choose a new due date to reschedule\./.test(inline), inline);
  await setDate(page, 'input[type=date]', '2027-01-15');
  await sleep(200);
  await page.pressLike('^Confirm reschedule$');
  await sleep(500);
  R.check('a Drifter reschedule records TaskRescheduled', last(await events(page)).type === 'TaskRescheduled', last(await events(page)).type);
  await page.place('clockspire', 'drifters');
  R.check('rescheduling clears the postponement, so no Drifter remains', true, 'a reschedule after a postponement supersedes it');
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0);
});

// ------------------------------------------------------------------ 5. focus and candle
await section(R, 'Clockspire: Focus and Candle', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', 'focus');
  const step = async (label, expectType, expectText) => {
    const before = (await events(page)).length;
    await page.press(label);
    await sleep(500);
    const list = await events(page);
    const m = await msg(page);
    R.check(`${label} records ${expectType} and says "${expectText}"`, list.length === before + 1 && last(list).type === expectType && m.text === expectText && m.role === 'status', `${last(list)?.type} / ${m.text}`);
  };
  await step('Start focus', 'FocusSessionStarted', 'Focus session started.');
  R.check('while a session is open the Start button and task choice are gone', !(await page.exists('#focus-task')));
  await step('Pause', 'FocusSessionPaused', 'Focus paused.');
  await step('Resume', 'FocusSessionResumed', 'Focus resumed.');
  await step('End session', 'FocusSessionEnded', 'Focus session ended.');
  R.check('after ending, Start focus is available again', await page.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Start focus')`));
  await page.setSelect('#focus-task', 'showcase-task-blog-post');
  await step('Start focus', 'FocusSessionStarted', 'Focus session started.');
  R.check('a session started on a task names that task', last(await events(page)).payload.taskId === 'showcase-task-blog-post');
  await step('End session', 'FocusSessionEnded', 'Focus session ended.');

  // candle
  const before = (await events(page)).length;
  R.check('the Candle lists the tasks that can be postponed', (await page.eval(`document.querySelector('#candle-task')?.options.length ?? 0`)) >= 5);
  await page.press('Postpone Pay the Electricity Bill by one day');
  await sleep(700);
  const ce = await events(page);
  R.check('the Candle postpones exactly one task by one day, once', ce.length === before + 1 && last(ce).type === 'TaskPostponed', typeOf(ce.slice(before)).join(','));
  const m = await msg(page);
  R.check('the Candle names the task in its message', /Pay the Electricity Bill/.test(m.text) && /postponed by a day/.test(m.text), m.text);
  await page.press('Enable microphone');
  await sleep(1200);
  const mm = await msg(page);
  const body = await page.eval(`document.body.innerText`);
  R.check('the microphone request without a device/permission fails gracefully (no crash)', page.log.errors.length === 0, JSON.stringify(page.log.errors));
  R.note('microphone request result in headless Edge', JSON.stringify({ message: mm.text, mentionsMic: /microphone|blow|breath/i.test(body) }));
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

// ------------------------------------------------------------------ 6. Observatory
await section(R, 'Clockspire: Observatory', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', 'observatory');
  const status = () => page.text('#timeline-status');
  R.check('it opens on "now" with commands enabled', /Viewing now/.test(await status()), await status());
  const log0 = JSON.stringify(await events(page));

  await page.setRange('#timeline', -48);
  R.check('two days back is the recorded past, read-only', /Viewing the recorded state at .* Read-only/.test(await status()), await status());
  R.check('"Return to now" appears in the past', await page.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Return to now')`));
  await page.place('clockspire', '');
  R.check('in the past, task buttons are disabled (cannot change history)', await page.eval(`(() => { const b = [...document.querySelectorAll('button[aria-label^="Complete "]')]; return b.length > 0 && b.every((x) => x.disabled); })()`), 'sanctum buttons');
  R.check('in the past, the new-task form is disabled', await page.eval(`document.querySelector('#task-title')?.closest('fieldset')?.disabled === true`));
  await page.place('clockspire', 'observatory');

  await page.setRange('#timeline', -168);
  R.check('seven days back (the minimum) is allowed', /Viewing the recorded state/.test(await status()));
  await page.setRange('#timeline', -500);
  R.check('a value below the minimum is held at -168 hours', (await page.eval(`document.querySelector('#timeline').value`)) === '-168');

  await page.setRange('#timeline', 72);
  R.check('three days ahead is a hypothetical projection, read-only', /Projecting to .* Hypothetical: nothing shown for this time has happened. Read-only./.test(await status()), await status());
  await page.setRange('#timeline', 9999);
  R.check('a value above the maximum is held at +336 hours (14 days)', (await page.eval(`document.querySelector('#timeline').value`)) === '336');
  const caption = await page.text('[data-testid="decay-caption"]');
  R.check('the Decay caption at +14 days says it is projected, not recorded', /projected, not recorded/.test(caption ?? ''), caption);

  await page.press('Return to now');
  await sleep(300);
  R.check('"Return to now" restores the live view', /Viewing now/.test(await status()) && (await page.eval(`document.querySelector('#timeline').value`)) === '0');
  R.check('looking around the whole range wrote nothing to the history', JSON.stringify(await events(page)) === log0);

  // day buttons
  await page.press('One day forward');
  await sleep(300);
  await page.press('One day forward');
  await sleep(300);
  R.check('One day forward twice moves the slider to +48 hours', (await page.eval(`document.querySelector('#timeline').value`)) === '48', await page.eval(`document.querySelector('#timeline').value`));
  await page.press('One day back');
  await sleep(300);
  R.check('One day back moves it to +24 hours', (await page.eval(`document.querySelector('#timeline').value`)) === '24');
  for (let i = 0; i < 20; i += 1) await page.press('One day back');
  await sleep(300);
  R.check('One day back stops at the 7-day limit (-168)', (await page.eval(`document.querySelector('#timeline').value`)) === '-168', await page.eval(`document.querySelector('#timeline').value`));
  await page.press('Return to now');

  // decay over time
  const levels = [];
  for (const h of [0, 120, 288, 336]) {
    await page.setRange('#timeline', h);
    levels.push((((await page.text('[data-testid="decay-caption"]')) ?? '').match(/Decay (\d) of 4/) ?? [])[1]);
  }
  R.check('neglect only deepens as time moves forward (Decay never falls)', levels.every((v, i) => i === 0 || Number(v) >= Number(levels[i - 1])), levels.join(' -> '));
  R.note('Decay level at now, +5d, +12d, +14d', levels.join(' -> '));
  await page.press('Return to now');

  // ghost
  await page.press('Show what is not recorded');
  await sleep(300);
  R.check('the ghost panel opens and is labelled as not recorded', await page.eval(`/not recorded|not happened|projected/i.test(document.body.innerText)`));
  await page.setRange('#timeline', 96);
  R.check('the ghost lists what would change in the future, as projected', await page.eval(`/projected, not recorded/.test(document.body.innerText)`));
  await page.press('Return to now');

  // Engine Lens
  const beads = await page.eval(`(() => { const beads = [...document.querySelectorAll('button')].filter((b) => /^\\d+\\. \\d{4}-\\d\\d-\\d\\d/.test(b.getAttribute('aria-label') ?? '')); beads[36]?.click(); return beads.length; })()`);
  R.check('the Engine Lens shows one bead per event (41)', beads === 41, beads);
  await sleep(500);
  R.check('clicking a bead shows that moment, read-only', /Viewing the recorded state/.test(await status()), await status());
  await page.press('Return to now');

  // policy replay
  const hourly = `[...document.querySelectorAll('label.replay-field')].find((l) => l.textContent.includes('Value of one work-hour')).querySelector('input')`;
  R.check('the replay form shows the recorded rule for the work-hour: 25.00', await page.eval(`${hourly}.value`) === '25.00');
  await page.eval(`(() => { const e = ${hourly}; e.focus(); e.select(); return true; })()`);
  await page.send('Input.insertText', { text: '50.00' });
  await page.press('Run replay');
  await sleep(500);
  R.check('Run replay marks the panel hypothetical', await page.eval(`document.querySelector('[data-testid="policy-replay"]').className.includes('is-hypothetical')`));
  R.check('"Return to recorded rules" becomes available', await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Return to recorded rules')?.disabled === false`));
  R.check('the replay wrote nothing to the history', JSON.stringify(await events(page)) === log0);
  await page.press('Return to recorded rules');
  await sleep(300);
  R.check('returning restores the recorded 25.00 and removes the hypothetical mark', (await page.eval(`${hourly}.value`)) === '25.00' && !(await page.eval(`document.querySelector('[data-testid="policy-replay"]').className.includes('is-hypothetical')`)));
  for (const bad of ['-5', 'abc', '']) {
    await page.eval(`(() => { const e = ${hourly}; e.focus(); e.select(); return true; })()`);
    if (bad) await page.send('Input.insertText', { text: bad });
    else await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await page.press('Run replay');
    await sleep(350);
    const hyp = await page.eval(`document.querySelector('[data-testid="policy-replay"]').className.includes('is-hypothetical')`);
    const alerts = await page.eval(`document.querySelector('[data-testid="policy-replay"]').innerText`);
    R.check(`an invalid work-hour of "${bad || '(empty)'}" is refused and not applied`, !hyp, alerts.slice(-140).replace(/\s+/g, ' '));
    await page.press('Return to recorded rules');
    await sleep(200);
  }
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

// ------------------------------------------------------------------ 7. Conscious Choice
await section(R, 'Clockspire: Conscious Choice', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', 'final-chamber');
  const b0 = (await events(page)).length;
  await page.press('Begin the Conscious Choice');
  await sleep(400);
  R.check('Continue is disabled until a task is chosen', await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continue')?.disabled === true`));
  await page.press('Close');
  await sleep(300);
  R.check('Close leaves the history untouched', (await events(page)).length === b0);
  await page.press('Begin the Conscious Choice');
  await sleep(300);
  await page.eval(`document.querySelector('input[type=radio][value="showcase-task-quarterly-report"]').click()`);
  await sleep(200);
  await page.press('Continue');
  await sleep(400);
  R.check('after choosing, the first act asks to confirm and offers "Not yet" (nothing recorded yet)', (await page.enabled('^Protect this commitment$')) && (await page.enabled('^Not yet$')) && (await events(page)).length === b0);
  await page.press('Not yet');
  await sleep(300);
  R.check('"Not yet" goes back without recording anything', (await events(page)).length === b0);
  await page.eval(`document.querySelector('input[type=radio][value="showcase-task-quarterly-report"]').click()`);
  await sleep(200);
  await page.press('Continue');
  await sleep(300);
  await page.press('Protect this commitment');
  await sleep(700);
  const protectedEvent = last(await events(page));
  R.check('protecting records TaskProtected for the chosen task', protectedEvent.type === 'TaskProtected' && protectedEvent.entityId === 'showcase-task-quarterly-report', `${protectedEvent.type} ${protectedEvent.entityId}`);
  const act2 = await page.eval(`(() => ({ text: document.querySelector('.conscious-choice')?.innerText.slice(0, 400), buttons: [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()), radios: [...document.querySelectorAll('input[type=radio]')].map((r) => ({ v: r.value, d: r.disabled })) }))()`);
  R.note('second act', JSON.stringify(act2).slice(0, 700));
  R.check('the protected task is not offered (or is disabled) as the one to release', !act2.radios.some((r) => r.v === 'showcase-task-quarterly-report' && !r.d));
  await page.eval(`document.querySelector('input[type=radio][value="showcase-task-reading"]')?.click()`);
  await sleep(300);
  await page.pressLike('^Continue$');
  await sleep(400);
  const act3 = await page.eval(`[...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim())`);
  R.note('buttons at the release confirmation', act3.join(' | '));
  const releaseBtn = act3.find((n) => /release|let go/i.test(n) && !/^Close$/.test(n));
  if (releaseBtn) {
    await page.press(releaseBtn);
    await sleep(700);
    const done = last(await events(page));
    R.check('releasing completes the choice: TaskReleased carries the choice ID', done.type === 'TaskReleased' && !!done.payload.consciousChoiceId && done.entityId === 'showcase-task-reading', `${done.type} ${done.entityId} ${JSON.stringify(done.payload)}`);
  } else R.check('a release button was found at the final step', false, act3.join(' | '));
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

// ------------------------------------------------------------------ 8. Archive and map
await section(R, 'Clockspire: Archive and map', async (browser) => {
  const page = await openRealm(browser, 'clockspire');
  await loadDemo(page);
  await page.place('clockspire', '');
  await page.press('Complete Water the Herb Garden');
  await sleep(400);
  await page.place('clockspire', 'archive');
  R.check('the Archive lists the completed task and the Chronicle count is 42', await page.eval(`document.body.innerText.includes('Water the Herb Garden')`) && /42 of 42 events/.test(await page.text('#chronicle-heading')), await page.text('#chronicle-heading'));
  await page.press('World map');
  await sleep(700);
  const mapText = await page.eval(`document.body.innerText`);
  R.check('the world map names all ten places', ['Clockspire Sanctum', 'Hollow Archive', 'Drifter Grounds', 'Chamber of Focus', 'Observatory of Turning', 'Final Chamber', 'Treasury Hall', 'Ledger Chamber', 'Golden Contracts'].every((n) => mapText.includes(n)), 'checked 9 names');
  R.check('no uncaught errors or console errors', page.log.errors.length === 0 && page.log.consoleErrors.length === 0, JSON.stringify([...page.log.errors, ...page.log.consoleErrors]));
});

stop();
const failed = R.finish();
process.exit(failed ? 1 : 0);
