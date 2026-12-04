import { useEffect, useRef, useState } from 'react';
import { AMBIENT, REACTIONS, voiceFile, type ReactionKey, type ReactionLine } from './reactions';
import type { StoryVoice } from './sceneScript';
import './story.css';

/**
 * The characters' voices inside the real application: the owner's Part III state-driven lines
 * (reactions.ts). A line plays only for a REAL accepted event or a state that is really true; the
 * cinematic scene dialogue belongs to the story player. Nothing here writes a domain event.
 */

/** States the app reports (each call replaces the list) and one-off moments it signals. */
export type StoryMoment =
  | 'deadline-within-24h'
  | 'task-overdue'
  | 'tasks-quiet'
  | 'view-past'
  | 'view-future'
  | 'choice-in-progress'
  | 'choice-complete'
  | 'drifters-present'
  | 'no-leaks'
  | 'drifter-caught'
  | 'contract-old-and-small'
  | 'contract-small-not-old'
  | 'contract-old-not-small'
  | 'null-arrives'
  | 'rejected';

const SOUND_KEY = 'entropy.story.sound';
const SAID_KEY = 'entropy.voices.said'; // per browser session: a state is remarked on once
/** A voice waits this long so the action's own sound effect is heard first. */
const AFTER_EFFECT_MS = 650;
const CAST: Record<StoryVoice, { name: string; title: string; img: string }> = {
  nyxara: { name: 'Nyxara', title: 'The Last Archivist', img: '/story/assets/characters/nyxara.webp' },
  aevaryn: { name: 'Aevaryn', title: 'Keeper of the Turning', img: '/aevaryn-cutout.webp' },
  tick: { name: 'Tick', title: 'Clockwork Raven', img: '/story/assets/characters/tick.webp' },
  morvex: { name: 'Morvex', title: 'Collector of Leaks', img: '/story/assets/characters/morvex-cutout.webp' },
  null: { name: 'The Null', title: 'Lord of the Unspent Hours', img: '/story/assets/characters/null.webp' },
  drifter: { name: 'Drifters', title: 'Born of “later”', img: '/story/assets/characters/drifter.webp' },
};

const STORY_FILES = ['index.html', 'boot.js', 'styles.css', 'living.css', 'engine.js', 'story.js', 'library.js', 'world.js', 'actors.js', 'hand.js', 'transitions.js', 'sound.js', 'sound-map.js'];
let storyPrefetched = false;
/** Low-priority prefetch of the film player's own files (never blocks, never throws). */
function prefetchStoryOnce(): void {
  if (storyPrefetched || typeof document === 'undefined') return;
  storyPrefetched = true;
  const run = () => {
    for (const f of STORY_FILES) {
      const l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = `/story/${f}`;
      document.head.appendChild(l);
    }
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  window.setTimeout(() => (idle ? idle(run, { timeout: 4000 }) : run()), 3000);
}

function voicesAllowed(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return typeof window !== 'undefined' && !navigator.webdriver && !env?.VITEST;
}

// ---- reports from the app
type Report = { kind: 'event'; type: string; repeat: boolean } | { kind: 'moment'; moment: StoryMoment };
const listeners = new Set<(r: Report) => void>();
let truths: readonly StoryMoment[] = [];
/** After the engine ACCEPTED an event. `repeat`: a postponement of an already postponed task. */
export function storyEvent(eventType: string, detail: { repeat?: boolean } = {}): void {
  listeners.forEach((l) => l({ kind: 'event', type: eventType, repeat: detail.repeat === true }));
}
/** A one-off moment that really happened (a Drifter caught, a contract brought forward, a rejection). */
export function storyState(moment: StoryMoment): void {
  listeners.forEach((l) => l({ kind: 'moment', moment }));
}
/** Everything that is really true right now; replaces the previous list. */
export function storyStates(now: readonly StoryMoment[]): void {
  const before = truths;
  truths = now;
  now.filter((m) => !before.includes(m)).forEach(storyState); // only what has just become true
}

const turn = new Map<ReactionKey, number>();
function pick(key: ReactionKey): ReactionLine & { file: string } {
  const options = REACTIONS[key];
  const i = (turn.get(key) ?? 0) % options.length;
  turn.set(key, (turn.get(key) ?? 0) + 1);
  const l = options[i]!;
  return { ...l, file: l.voice ?? voiceFile(key, i) };
}
function saidThisSession(key: string): boolean {
  try {
    const said: unknown = JSON.parse(sessionStorage.getItem(SAID_KEY) ?? '[]');
    if (Array.isArray(said) && said.includes(key)) return true;
    sessionStorage.setItem(SAID_KEY, JSON.stringify([...(Array.isArray(said) ? said : []), key]));
  } catch {
    /* storage off */
  }
  return false;
}

export function StoryDirector({ realm, place }: { realm: 'clockspire' | 'gilded-abyss'; place: string }) {
  const [line, setLine] = useState<ReactionLine>();
  // Owner: "sound effects play but the dialogue has no voice". Effects played unless the visitor chose
  // Mute ('off'), while voices waited for an explicit 'on'. One rule for both now: on unless muted.
  const [sound, setSound] = useState(() => voicesAllowed() && localStorage.getItem(SOUND_KEY) !== 'off');
  const [blocked, setBlocked] = useState(false);
  const voice = useRef<HTMLAudioElement | undefined>(undefined);
  const current = useRef<ReactionKey | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const startTimer = useRef<number | undefined>(undefined);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const placeRef = useRef(place);
  placeRef.current = place;

  const stop = () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(startTimer.current);
    voice.current?.pause();
    voice.current = undefined;
    current.current = undefined;
    setLine(undefined);
  };

  /** One voice at a time. A reaction to the visitor's action cuts in; an ambient remark never does. */
  const speak = (key: ReactionKey) => {
    if (!voicesAllowed()) return;
    if (current.current) {
      if (AMBIENT.has(key)) return;
      stop();
    }
    const l = pick(key);
    current.current = key;
    // with sound, the words appear the moment the voice starts (not while the file is still loading)
    if (!soundRef.current) setLine(l);
    const done = () => {
      if (current.current !== key) return;
      timer.current = window.setTimeout(stop, 900); // the words stay a moment after the voice ends
    };
    let fallback = false;
    const timed = () => {
      if (fallback || current.current !== key) return;
      fallback = true;
      timer.current = window.setTimeout(stop, Math.max(2800, l.text.length * 65));
    };
    if (!soundRef.current) return timed();
    // Owner: the action's sound effect (chime, click) plays first; the character speaks just after it,
    // so the two never talk over each other.
    window.clearTimeout(startTimer.current);
    startTimer.current = window.setTimeout(() => {
      if (current.current === key) play();
    }, AFTER_EFFECT_MS);
    const play = () => {
    const a = new Audio(l.file); // a missing file (not recorded yet) simply leaves the caption
    a.volume = 1;
    voice.current = a;
    a.onplaying = () => current.current === key && setLine(l);
    a.onended = done;
    a.onerror = () => {
      if (current.current === key) setLine(l);
      timed();
    };
    a.play().then(
      () => setBlocked(false),
      (err: unknown) => {
        // only a browser that wants a click first asks for "Enable sound"; a missing file just shows words
        if (err instanceof DOMException && err.name === 'NotAllowedError') setBlocked(true);
        if (current.current === key) setLine(l);
        timed();
      },
    );
    };
  };

  // what each real report means, here
  useEffect(() => {
    const on = (r: Report) => {
      const at = placeRef.current;
      if (r.kind === 'event') {
        switch (r.type) {
          case 'TaskCreated':
            return speak('tick-task-created');
          case 'TaskCompleted':
            return speak((turn.get('tick-completed') ?? 0) <= (turn.get('nyxara-completed') ?? 0) ? 'tick-completed' : 'nyxara-completed');
          case 'TaskPostponed':
            return speak(r.repeat ? 'null-repeat-postpone' : 'nyxara-postponed');
          case 'TaskPostponementRestored':
          case 'TaskRescheduled':
          case 'TaskReleased':
            return at === 'drifters' ? speak('drifter-released') : undefined;
          case 'SubscriptionCancelled':
            return speak('morvex-cancelled');
          default:
            return undefined;
        }
      }
      switch (r.moment) {
        case 'deadline-within-24h':
          return saidThisSession('deadline') ? undefined : speak('tick-deadline');
        case 'task-overdue':
          return saidThisSession('overdue') ? undefined : speak('tick-overdue');
        case 'view-past':
          return speak('nyxara-history');
        case 'view-future':
          return speak('nyxara-projection');
        case 'choice-complete':
          return speak('null-after-ending');
        case 'drifter-caught':
          return speak('drifter-captured');
        case 'contract-old-and-small':
        case 'contract-old-not-small':
          return speak('morvex-review');
        case 'contract-small-not-old':
          return speak('morvex-small');
        case 'null-arrives':
          return speak('null-ambient');
        case 'rejected':
          return realm === 'clockspire' ? speak('tick-invalid') : undefined;
        default:
          return undefined;
      }
    };
    listeners.add(on);
    return () => void listeners.delete(on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // arriving somewhere: a short remark that fits what is really there, once per visit
  useEffect(() => {
    if (!voicesAllowed()) return undefined;
    const has = (m: StoryMoment) => truths.includes(m);
    const later = (ms: number, key: ReactionKey, still: () => boolean) =>
      window.setTimeout(() => placeRef.current === place && still() && speak(key), ms);
    const timers: number[] = [];
    if (place === 'drifters') {
      timers.push(later(1500, 'drifter-roaming', () => has('drifters-present')));
      const tease = () => {
        timers.push(
          window.setTimeout(() => {
            if (placeRef.current !== place) return;
            if (has('drifters-present')) speak('drifter-evading');
            tease();
          }, 45_000 + Math.random() * 30_000),
        );
      };
      tease();
    }
    if (place === 'contracts') timers.push(later(2000, 'morvex-quiet', () => has('no-leaks')));
    if (place === 'final') {
      // the Null makes his entrance here first; "Choose one…" waits until that apparition has gone
      // (never both at once), at most ~20 s, then a breath of stillness
      let waited = 0;
      const whenClear = () => {
        if (placeRef.current !== place) return;
        const apparition = document.querySelector('.null-intrusion');
        if ((apparition || waited < 7000) && waited < 20_000) {
          waited += 1000;
          timers.push(window.setTimeout(whenClear, 1000));
          return;
        }
        timers.push(later(1500, 'null-choice', () => has('choice-in-progress') && !document.querySelector('.null-intrusion')));
      };
      timers.push(window.setTimeout(whenClear, 1000));
    }
    if (place === 'sanctum') timers.push(later(30_000, 'tick-quiet', () => has('tasks-quiet')));
    // a visitor who has not moved for a minute gets a gentle word, once per visit
    let idle = window.setTimeout(() => speak('nyxara-guidance'), 60_000);
    const moved = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => speak('nyxara-guidance'), 60_000);
    };
    const said = () => window.clearTimeout(idle);
    window.addEventListener('pointerdown', moved);
    window.addEventListener('keydown', moved);
    const once = window.setTimeout(said, 61_000 * 5);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(idle);
      window.clearTimeout(once);
      window.removeEventListener('pointerdown', moved);
      window.removeEventListener('keydown', moved);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  useEffect(() => () => voice.current?.pause(), []);

  // Walking in from the Prologue's "Enter Clockspire": the same golden light fades away over the realm,
  // so the film's last frame and the Sanctum's first one meet without a jump.
  useEffect(() => {
    let kind: string | null;
    try {
      kind = sessionStorage.getItem('entropy.arriving'); // '1': through the golden doors; 'night': out of any film
      if (kind !== '1' && kind !== 'night') return;
      sessionStorage.removeItem('entropy.arriving');
    } catch {
      return;
    }
    const light = document.createElement('div');
    light.className = kind === 'night' ? 'arrival-light arrival-night' : 'arrival-light';
    light.setAttribute('aria-hidden', 'true');
    document.body.appendChild(light);
    const done = window.setTimeout(() => light.remove(), 2200);
    return () => {
      window.clearTimeout(done);
      light.remove();
    };
  }, []);

  if (!voicesAllowed()) return null;
  // Owner (lag from app to film): like the story does between scenes, fetch the film player ahead of time,
  // once the page is idle, so a film opens from cache instead of loading cold.
  prefetchStoryOnce();
  const turnSound = (on: boolean) => {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    window.dispatchEvent(new Event('entropy-sound')); // Tick's own sounds follow this one switch
    setSound(on);
    setBlocked(false);
    if (!on) voice.current?.pause();
  };
  const cast = line ? CAST[line.who] : undefined;
  return (
    <>
      <div className="story-sound">
        {!sound || blocked ? (
          <button type="button" className="story-sound-on" onClick={() => turnSound(true)}>
            Enable sound
          </button>
        ) : (
          <button type="button" className="story-sound-off" onClick={() => turnSound(false)} aria-label="Mute the characters">
            Mute
          </button>
        )}
      </div>
      {line && cast && (
        <aside className={`story-plate who-${line.who}`} aria-live="polite">
          <img className="story-face" src={cast.img} alt="" />
          <div className="story-words">
            <p className="story-who">
              <b>{cast.name}</b> <small>{cast.title}</small>
            </p>
            <p className="story-line">{line.text}</p>
          </div>
          <button type="button" className="story-skip" onClick={stop}>
            Close
          </button>
        </aside>
      )}
    </>
  );
}
