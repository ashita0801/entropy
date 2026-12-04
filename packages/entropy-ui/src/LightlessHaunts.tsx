import { useEffect, useRef, useState } from 'react';
import candleUrl from './assets/lightless/candle.webp';
import hourglassUrl from './assets/lightless/hourglass.webp';
import keyUrl from './assets/lightless/key.webp';
import mothUrl from './assets/lightless/moth.webp';
import './lightless-haunts.css';
import { playCue } from './soundCues';

/** A looping sound from the owner's set; silent under Mute, in tests and where audio is refused. */
function loop(file: string, volume: number): HTMLAudioElement | undefined {
  try {
    if (navigator.webdriver || localStorage.getItem('entropy.story.sound') === 'off' || typeof Audio === 'undefined') return undefined;
    const a = new Audio(`/story/audio/sfx/${file}.mp3`);
    a.loop = true;
    a.volume = volume;
    void a.play()?.catch(() => undefined);
    return a;
  } catch {
    return undefined;
  }
}

/**
 * Owner 2026-12-04: spooky, goofy things in the Lightless Hour instead of more text buttons. They wake
 * only when your candle comes near, and none of them is a way out:
 * - a clock that starts ticking wrong (backwards, stuttering) in your light;
 * - an hourglass that keeps turning itself over, a timer that never runs;
 * - a spare candle that flares for a second and dies again, lighting the room for a breath;
 * - a moth asleep on that candle, which flies into the flare and burns out (it comes back later);
 * - a key "to the light" that slips away from your flame and, when caught, fits nothing.
 * Shown only inside the Lightless Hour. Purely visual: nothing is recorded.
 */
interface Props {
  /** Says a line in the Lightless Hour's whisper row. */
  readonly whisper: (text: string) => void;
}

type HauntId = 'clock' | 'hourglass' | 'candle' | 'key';
/** Where each thing stands (percent of the screen), clear of the decoys and the sigil. */
const SPOTS: Record<HauntId, { x: number; y: number }> = {
  clock: { x: 84, y: 9 },
  hourglass: { x: 88, y: 44 },
  candle: { x: 22, y: 58 },
  key: { x: 52, y: 90 },
};
/** The key's hiding places: each time it is caught, it vanishes and turns up at the next one. */
const KEY_SPOTS = [SPOTS.key, { x: 36, y: 24 }, { x: 72, y: 68 }, { x: 10, y: 95 }];
/** How near (px) your candle must come to wake a thing. */
const WAKE_PX = 170;
const FLARE_MS = 1100;
const FLARE_COOLDOWN_MS = 6000;
const MOTH_BACK_MS = 12000;

const LINES = {
  clock: ['The clock forgot which way the hours go.', 'Tock. Tick. Tock-tock. It is guessing now.', 'Every hand points to later.'],
  hourglass: ['The sand will not fall while you watch it.', 'It turns itself over. The hour never starts.', 'A timer that only waits.'],
  candle: ['Another flame lives a breath, then gives up. Only yours lasts.', 'The spare candle remembers light for one second.'],
  moth: ['The moth loved the light too much.', 'Ash, and a little gold. It will be back.'],
  key: ['The key to the light. It fits nothing.', 'There is no lock in the dark. Only your flame.', 'It slips away. Keys here are shy.'],
};
const pick = (list: readonly string[], n: number) => list[n % list.length]!;

export function LightlessHaunts({ whisper }: Props) {
  const [awake, setAwake] = useState<ReadonlySet<HauntId>>(new Set());
  const awakeNow = useRef<ReadonlySet<HauntId>>(new Set());
  const [flare, setFlare] = useState(false);
  const [moth, setMoth] = useState<'resting' | 'burning' | 'gone'>('resting');
  const mothNow = useRef<'resting' | 'burning' | 'gone'>('resting');
  const [keyAt, setKeyAt] = useState(0);
  const [keyTurn, setKeyTurn] = useState(false);
  const [spin, setSpin] = useState<HauntId | undefined>(undefined);
  const refs = useRef<Partial<Record<HauntId, HTMLElement | null>>>({});
  const lastFlare = useRef(0);
  const said = useRef(0);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Sound (owner: "no audio is audible"): a low dark bed for the whole hour, and the clock ticking
  // wrong (its speed lurches) only while your light is on it.
  useEffect(() => {
    const bed = loop('bg_dark', 0.22);
    return () => bed?.pause();
  }, []);
  const clockAwake = awake.has('clock');
  useEffect(() => {
    if (!clockAwake) return undefined;
    const tick = loop('ticking2', 0.5);
    const lurch = window.setInterval(() => {
      if (tick) tick.playbackRate = 0.55 + Math.random() * 1.1;
    }, 650);
    return () => {
      clearInterval(lurch);
      tick?.pause();
    };
  }, [clockAwake]);

  const say = (list: readonly string[]) => whisper(pick(list, said.current++));

  // The spare candle flares; the moth on it goes into the flame.
  const flareUp = () => {
    const now = performance.now();
    if (now - lastFlare.current < FLARE_COOLDOWN_MS) return;
    lastFlare.current = now;
    playCue('breath_in', 0.5);
    playCue('glow', 0.7, 120);
    setFlare(true);
    later(() => setFlare(false), FLARE_MS);
    if (mothNow.current !== 'resting') return;
    const setBoth = (m: 'resting' | 'burning' | 'gone') => {
      mothNow.current = m;
      setMoth(m);
    };
    setBoth('burning');
    playCue('rustle', 0.5, 150);
    playCue('snap', 0.5, 700);
    playCue('breath_out', 0.35, 900);
    later(() => setBoth('gone'), 1600);
    later(() => setBoth('resting'), MOTH_BACK_MS);
    later(() => say(LINES.moth), 900);
  };

  // Wake whatever your candle comes near (once a frame at most).
  useEffect(() => {
    let frame = 0;
    let p = { x: -999, y: -999 };
    const check = () => {
      frame = 0;
      const next = new Set<HauntId>();
      (Object.keys(SPOTS) as HauntId[]).forEach((id) => {
        const el = refs.current[id];
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - p.x;
        const dy = r.top + r.height / 2 - p.y;
        const d = Math.hypot(dx, dy);
        if (d < WAKE_PX) next.add(id);
      });
      const was = awakeNow.current;
      if (next.has('candle') && !was.has('candle')) flareUp();
      if (next.has('clock') && !was.has('clock')) say(LINES.clock);
      if (next.has('hourglass') && !was.has('hourglass')) {
        say(LINES.hourglass);
        playCue('glass', 0.45, 0, 2500);
      }
      if (next.has('key') && !was.has('key')) playCue('hum', 0.4, 0, 2500);
      if (next.size !== was.size || [...next].some((id) => !was.has(id))) {
        awakeNow.current = next;
        setAwake(next);
      }
    };
    const onMove = (e: PointerEvent) => {
      p = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(check);
    };
    // the dark is taller than the screen: scrolling brings things under your flame too
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    // Owner: the mouse wheel did not scroll the dark (only dragging the scrollbar did). The wheel lands on
    // the fixed dark/candle layers, whose scroll chain skips the dark's own scroller. Scroll it ourselves.
    const onWheel = (e: WheelEvent) => {
      const layer = document.querySelector<HTMLElement>('.lightless-layer');
      if (!layer || e.ctrlKey || !layer.contains(e.target as Node)) return;
      if (layer.scrollHeight <= layer.clientHeight) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? layer.clientHeight : 1;
      e.preventDefault();
      layer.scrollTop += e.deltaY * unit;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('wheel', onWheel, { passive: false });
    whisper('Things hide all through the dark. Scroll down, and search with your flame.');
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('wheel', onWheel);
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const poke = (id: HauntId) => {
    setSpin(id);
    later(() => setSpin((s) => (s === id ? undefined : s)), 1400);
    if (id === 'candle') {
      lastFlare.current = 0;
      flareUp();
      say(LINES.candle);
    } else if (id === 'key') {
      // caught: it turns in a lock that is not there, crumbles to smoke, and hides somewhere else
      setKeyTurn(true);
      say(LINES.key);
      playCue('click', 0.6, 300);
      playCue('chains', 0.4, 600);
      playCue('giggles', 0.35, 1300);
      later(() => {
        setKeyTurn(false);
        setKeyAt((k) => (k + 1) % KEY_SPOTS.length);
      }, 1500);
    } else {
      say(LINES[id]);
      playCue(id === 'clock' ? 'tick' : 'spell', 0.55);
    }
  };

  const at = (s: { x: number; y: number }) => ({ left: `${s.x}%`, top: `${s.y}%` });
  const cls = (id: HauntId, extra = '') =>
    `lightless-haunt haunt-${id}${awake.has(id) ? ' is-awake' : ''}${spin === id ? ' is-poked' : ''}${extra}`;
  const keySpot = KEY_SPOTS[keyAt]!;

  return (
    <>
      <div className="lightless-haunts" aria-hidden="true">
        <div ref={(el) => { refs.current.clock = el; }} className={cls('clock')} style={at(SPOTS.clock)} onClick={() => poke('clock')}>
          <svg viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
            <circle r="46" className="hc-rim" />
            <circle r="40" className="hc-face" />
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} y1="-36" y2={i % 3 ? -32 : -29} transform={`rotate(${i * 30})`} className="hc-mark" />
            ))}
            <line y1="4" y2="-22" className="hc-hour" />
            <line y1="6" y2="-33" className="hc-minute" />
            <line y1="8" y2="-36" className="hc-second" />
            <circle r="3" className="hc-pin" />
          </svg>
        </div>
        <div ref={(el) => { refs.current.hourglass = el; }} className={cls('hourglass')} style={at(SPOTS.hourglass)} onClick={() => poke('hourglass')}>
          <img src={hourglassUrl} alt="" draggable={false} />
        </div>
        <div ref={(el) => { refs.current.candle = el; }} className={cls('candle', flare ? ' is-flaring' : '')} style={at(SPOTS.candle)} onClick={() => poke('candle')}>
          <img src={candleUrl} alt="" draggable={false} />
          {moth === 'resting' && <img className="haunt-moth" src={mothUrl} alt="" draggable={false} />}
        </div>
        <div
          ref={(el) => { refs.current.key = el; }}
          className={cls('key', keyTurn ? ' is-turning' : '')}
          style={at(keySpot)}
          onClick={() => poke('key')}
        >
          <img src={keyUrl} alt="" draggable={false} />
        </div>
      </div>
      {/* Above the darkness: the spare candle's one-second flare lights the room, and the moth burns in it. */}
      <div className={`lightless-flare${flare ? ' is-on' : ''}`} style={at(SPOTS.candle)} aria-hidden="true">
        <span className="flare-glow" />
        {moth === 'burning' && (
          <span className="flare-moth">
            <img src={mothUrl} alt="" draggable={false} />
            <i className="ash a1" />
            <i className="ash a2" />
            <i className="ash a3" />
          </span>
        )}
      </div>
    </>
  );
}
