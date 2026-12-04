/**
 * Sound effects for the whole app, from the owner's sound set (/story/audio/sfx, shared with the story).
 *
 * It only listens: to the result note an action leaves ("…" completed.), to a few things appearing on
 * the page (the Null surging in, the map opening, an overdue mark), and to a few clicks. It never
 * changes state, and no component has to know about it. Quiet by design, ducked under a speaking
 * character, silent when the visitor pressed Mute (`entropy.story.sound` = 'off') and in tests.
 */
const BASE = '/story/audio/sfx/';
const MASTER = 0.5;

type Cue = readonly [file: string, volume: number, delayMs?: number];

/** Result notes (the ok text an action produces) -> sound. First match wins. */
const NOTE_CUES: ReadonlyArray<readonly [RegExp, readonly Cue[]]> = [
  [/ completed\.$/, [['stamp', 0.55], ['correct', 0.25, 160]]],
  [/postponed by a day/, [['tick', 0.6], ['whoosh', 0.2, 120]]],
  [/now carries a gold seal/, [['spell', 0.5], ['bell', 0.3, 250]]],
  [/^Restore:/, [['retrieve', 0.5]]],
  [/^Reschedule:| rescheduled\.$/, [['paper', 0.5]]],
  [/^Release:/, [['wings', 0.45], ['glow', 0.3, 200]]],
  [/ released\.$/, [['glow', 0.45], ['wind', 0.2, 150]]],
  [/ renamed to /, [['quill', 0.4]]],
  [/^Focus session ended/, [['bell', 0.45]]],
  [/^Focus (paused|resumed)/, [['click', 0.5]]],
  [/^Focus/, [['bell', 0.35]]],
  [/^(Income|Expense) recorded/, [['coins', 0.5]]],
  [/budget limit set/i, [['stamp', 0.5], ['coins', 0.2, 180]]],
  [/^Subscription .* added/, [['paper', 0.45], ['coins', 0.2, 200]]],
  [/ cancelled\.$/, [['chains', 0.45], ['glass', 0.2, 250]]],
  [/ voided\./, [['paper', 0.45]]],
  [/ added\.$|created/i, [['quill', 0.45]]],
];

let lastPlayed = new Map<string, number>();

function muted(): boolean {
  try {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
    return localStorage.getItem('entropy.story.sound') === 'off';
  } catch {
    return false;
  }
}

/** Plays one short effect. Throttled per file, ducked while a character speaks. Never throws. */
export function playCue(file: string, volume = 0.4, delayMs = 0, gapMs = 220): void {
  if (muted()) return;
  const go = () => {
    const now = performance.now();
    if (now - (lastPlayed.get(file) ?? -Infinity) < gapMs) return;
    lastPlayed.set(file, now);
    try {
      const a = new Audio(`${BASE}${file}.mp3`);
      const speaking = document.querySelector('.story-plate') !== null;
      a.volume = Math.min(1, volume * MASTER * (speaking ? 0.55 : 1));
      void a.play().catch(() => undefined); // before the first click the browser refuses: stay silent
    } catch {
      /* no audio here */
    }
  };
  if (delayMs > 0) window.setTimeout(go, delayMs);
  else go();
}

function playAll(cues: readonly Cue[]): void {
  for (const [file, volume, delay] of cues) playCue(file, volume, delay ?? 0);
}

const RANK: Record<string, number> = { faint: 0, present: 1, defined: 2 };

let installed = false;

/** Start listening. Call once, from the app's entry point (not in tests). */
export function installSoundCues(): void {
  if (installed || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  installed = true;
  lastPlayed = new Map();
  const bornAt = performance.now();
  const settled = () => performance.now() - bornAt > 4000; // nothing sounds for what was already there at load

  let lastNote = '';
  // The apps count every message they show (`data-note` on #message), so the same note shown again,
  // for example the same mistake made twice, sounds again (owner request 2026-12-04).
  let lastNoteSeq = '';
  let overdue = document.querySelectorAll('.badge.overdue').length;
  const presence = new WeakMap<Element, number>();
  let scanQueued = false;
  let listWasHere = false;
  let wasOver = document.querySelector('.budget-gauge.over') !== null;

  const scan = () => {
    // 1. The result note of an action.
    const note = document.getElementById('message');
    const text = note?.textContent?.trim() ?? '';
    const noteSeq = note?.getAttribute('data-note') ?? '';
    if (text && (text !== lastNote || noteSeq !== lastNoteSeq)) {
      if (note?.classList.contains('error')) playCue('warning', 0.35);
      else if (note?.classList.contains('info')) playCue('tap', 0.4);
      else {
        const hit = NOTE_CUES.find(([re]) => re.test(text));
        if (hit) playAll(hit[1]);
      }
    }
    lastNote = text;
    lastNoteSeq = noteSeq;

    // 2. A task falls overdue (the Observatory moved forward, or time passed).
    // Only once the list was already on screen, so the first load of saved tasks stays quiet.
    const nowOverdue = document.querySelectorAll('.badge.overdue').length;
    const listHere = document.querySelector('#active-tasks') !== null;
    if (settled() && listWasHere && listHere && nowOverdue > overdue) playCue('warning', 0.3, 0, 1500);
    overdue = nowOverdue;
    listWasHere = listHere;

    // 2b. The Gilded Abyss: spending passes the monthly limit (Morvex's moment).
    const over = document.querySelector('.budget-gauge.over') !== null;
    if (settled() && over && !wasOver) {
      playCue('chains', 0.4, 0, 3000);
      playCue('giggles', 0.3, 350, 3000);
    }
    wasOver = over;

    // 3. The Null grows more solid (recorded Conscious Choices): a cold whisper and a heartbeat.
    document.querySelectorAll('.the-null[data-presence]').forEach((el) => {
      const rank = RANK[el.getAttribute('data-presence') ?? ''] ?? 0;
      const before = presence.get(el);
      presence.set(el, rank);
      if (before !== undefined && rank > before) playCue('null_surge', 0.7, 0, 9000); // same sound; never twice at once
    });
  };

  const added = (node: Node) => {
    if (!(node instanceof Element)) return;
    const is = (sel: string) => node.matches(sel) || node.querySelector(sel) !== null;
    // The Null surges in and swells: a low boom, the dark swell of wind, whispers, a slow heartbeat.
    // The Null surges in and swells: the owner's short dark cinematic hit (8.6 s), one sound only.
    if (is('.null-intrusion')) {
      const strong = document.querySelector('.null-why-stronger, .null-why-neglect, .null-strength-defined') !== null;
      playCue('null_surge', strong ? 0.75 : 0.6, 0, 9000);
    }
    if (is('.world-map')) playCue('paper', 0.45);
    if (is('.threshold')) playCue('whisper', 0.3, 400, 5000);
    if (settled() && is('.tick-reaction')) playCue('raven', 0.3, 0, 8000);
    if (is('.drifter-caught')) playCue('snap', 0.5);
    if (is('.conscious-choice .choice-option, .choice-confirm')) playCue('circle', 0.35, 0, 1500);
  };

  new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach(added);
      if (r.type === 'attributes' && r.target instanceof Element && r.attributeName === 'class') {
        const el = r.target;
        if (el.classList.contains('drifter-caught') && !(r.oldValue ?? '').includes('drifter-caught')) playCue('snap', 0.5);
        // The Candle of the Last Hour: blown out (breath + snuff), guttering, lit again.
        if (el.classList.contains('candle-art')) {
          const was = r.oldValue ?? '';
          if (el.classList.contains('flame-out') && !was.includes('flame-out')) {
            playCue('breath_out', 0.7, 0, 1200);
            playCue('snap', 0.25, 380, 1200);
          } else if (el.classList.contains('flame-gutter') && !was.includes('flame-gutter')) playCue('wind', 0.3, 0, 1500);
          else if (el.classList.contains('flame-lit') && /flame-(out|smoke)/.test(was)) playCue('glow', 0.35, 0, 1500);
        }
      }
    }
    // one look per frame, however busy the page is
    if (!scanQueued) {
      scanQueued = true;
      requestAnimationFrame(() => {
        scanQueued = false;
        scan();
      });
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-presence', 'data-note'], attributeOldValue: true });
  scan();

  // A few clicks have their own small sound (the action itself, not its result).
  document.addEventListener(
    'click',
    (event) => {
      const el = event.target instanceof Element ? event.target.closest('button, summary, a') : null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      if (el.id === 'threshold-enter') playCue('portal', 0.45);
      else if (el.id === 'choice-open') playCue('bell', 0.35);
      else if (el.matches('.world-tools > summary, .world-drawer > summary, .task-more > summary')) playCue('folder', 0.3);
      else if (el.matches('.instrument-tabs button')) playCue('tap', 0.35);
    },
    true,
  );

  // Scrubbing the Observatory: a soft tick as time slides, never a rattle.
  document.addEventListener(
    'input',
    (event) => {
      const t = event.target;
      if (t instanceof HTMLInputElement && t.type === 'range' && t.closest('.observatory')) playCue('tick', 0.3, 0, 160);
    },
    true,
  );
}
