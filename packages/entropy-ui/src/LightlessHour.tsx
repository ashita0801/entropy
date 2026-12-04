import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  CLUES,
  createHoldDetector,
  DECOYS,
  HINT_TIMES_MS,
  hintStage,
  HOLD_EXIT_MS,
  revealPosition,
  TRUMPET_REVEAL_MS,
  type Decoy,
  type Reveal,
} from './lightless';
import './lightless.css';
import { LightlessGlyphs } from './LightlessGlyphs';
import { LightlessHaunts } from './LightlessHaunts';
import { playCue } from './soundCues';
import { BLOW_THRESHOLD, blowSettingsFor, createBlowDetector, describeMicError, openBlowMicrophone, type BlowMicrophone, type BlowSensitivity } from './micBlow';

interface LightlessHourProps {
  /** Real neglected things to reveal in the candle light (`lightlessReveals`). */
  readonly reveals: readonly Reveal[];
  readonly realmName: string;
  /** Opens the microphone for the optional blow exit. Injectable for tests; defaults to the real one. */
  readonly openMic?: () => Promise<BlowMicrophone>;
}

/** Owner: the entry button speaks in each realm's own voice (no "playful mode"). */
const ENTRY_LABEL: Record<string, string> = {
  Clockspire: 'Enter the Lightless Hour: walk the stopped clocks by candlelight',
  'Gilded Abyss': 'Enter the Lightless Hour: search the dark vault by candlelight',
};

/** How often the microphone level is read while the blow exit is listening. */
const MIC_SAMPLE_MS = 50;

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(prefers-contrast: more)').matches);

/**
 * The Lightless Hour: an opt-in dark mode where the pointer is a candle. Three decoy exits do not
 * work; the real way out is to hold your own flame still for two seconds. Safety nets: Tab always
 * reaches a "Return to light" button, hints escalate with time, reduced motion shows the exit at
 * once, and nothing is persisted (a reload returns to light). Records nothing.
 */
export function LightlessHour({ reveals, realmName, openMic = openBlowMicrophone }: LightlessHourProps) {
  const [mic, setMic] = useState<'off' | 'starting' | 'listening'>('off');
  const [micProblem, setMicProblem] = useState<string>();
  const micRef = useRef<BlowMicrophone | undefined>(undefined);
  const [sensitivity, setSensitivity] = useState<BlowSensitivity>('medium');
  const meter = useRef<HTMLSpanElement>(null);
  const stopMic = () => {
    micRef.current?.stop();
    micRef.current = undefined;
    setMic('off');
  };
  // Never leave the microphone open: stop it when the component goes away.
  useEffect(() => () => micRef.current?.stop(), []);
  const [phase, setPhase] = useState<'off' | 'notice' | 'dark'>('off');
  const [stage, setStage] = useState(0);
  const [used, setUsed] = useState<ReadonlySet<Decoy['id']>>(new Set());
  const [whisper, setWhisper] = useState('');
  const [holding, setHolding] = useState(false);
  const [trumpetShown, setTrumpetShown] = useState(false);
  // Owner: the dark keeps teasing. A hint shows for a moment, then is taken back.
  const [hintFlash, setHintFlash] = useState(false);
  const lastWhisperAt = useRef(0);
  const layer = useRef<HTMLDivElement>(null);
  const enter = useRef<HTMLButtonElement>(null);
  const hold = useRef(createHoldDetector());
  const reduced = useRef(false);

  function leave() {
    stopMic();
    setMicProblem(undefined);
    setPhase('off');
    setUsed(new Set());
    setWhisper('');
    setHolding(false);
    setTrumpetShown(false);
    // Focus goes back where it came from; nothing else in the page changed.
    queueMicrotask(() => enter.current?.focus());
  }

  // Owner: the words in the dark are also spoken, by a slow, low, eerie voice (the browser's own
  // speech voice, no recording needed). Only while the dark is open, never when sound is off.
  useEffect(() => {
    if (phase !== 'dark' || !whisper) return;
    speakInTheDark(whisper);
  }, [whisper, phase]);
  useEffect(() => () => hushTheDark(), []);
  useEffect(() => { if (phase === 'off') hushTheDark(); }, [phase]);

  useEffect(() => { lastWhisperAt.current = Date.now(); }, [whisper]);

  // The carved hint flashes in when it is due, then fades: the dark takes it back.
  useEffect(() => {
    if (phase !== 'dark' || stage < 2) return undefined;
    setHintFlash(true);
    const t = setTimeout(() => setHintFlash(false), 6000);
    return () => clearTimeout(t);
  }, [stage, phase]);

  // From the first hint on, the dark never goes quiet: every half minute or so it mocks you, or
  // offers a clue for a moment and then takes it back. Never over a line you just caused.
  useEffect(() => {
    if (phase !== 'dark' || stage < 1) return undefined;
    let t: ReturnType<typeof setTimeout>;
    let takeBack: ReturnType<typeof setTimeout> | undefined;
    let n = 0;
    const next = () => {
      t = setTimeout(() => {
        n += 1;
        if (Date.now() - lastWhisperAt.current > 8000) {
          if (n % 3 === 0) {
            // a clue, a few seconds of hope, then mockery
            setWhisper(CLUES[n % CLUES.length]!);
            if (stage >= 2) setHintFlash(true);
            takeBack = setTimeout(() => {
              setHintFlash(false);
              setWhisper(TEASES[(n + 1) % TEASES.length]!);
            }, 5500);
          } else {
            setWhisper(TEASES[n % TEASES.length]!);
          }
        }
        next();
      }, 24_000 + (n % 4) * 3_000);
    };
    next();
    return () => {
      clearTimeout(t);
      clearTimeout(takeBack);
    };
  }, [phase, stage]);

  // Hint timers (constants in lightless.ts; tested with fake timers).
  useEffect(() => {
    if (phase !== 'dark') return undefined;
    reduced.current = prefersReduced();
    setStage(hintStage(0, reduced.current));
    // Focus starts on the hidden exit, so the very next Tab or Enter by keyboard is a way out.
    layer.current?.querySelector<HTMLButtonElement>('.lightless-keyboard-exit')?.focus();
    if (reduced.current) return undefined;
    const timers = Object.values(HINT_TIMES_MS).map((ms) => setTimeout(() => setStage(hintStage(ms, false)), ms));
    // The hidden ear trumpet glints into sight one minute before the plain way out appears.
    timers.push(setTimeout(() => {
      setTrumpetShown(true);
      setWhisper('Listen. Low on your left, an old brass ear trumpet glints. Breathe into it, and blow out your flame.');
    }, TRUMPET_REVEAL_MS));
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  // The candle and its pool of light glide after the pointer (owner: "no lag, smooth, with ease").
  // Only two elements move, by transform (no repaint of the page): the light eases a fifth of the way
  // to the pointer each frame and stops once it has arrived. Reduced motion follows at once.
  useEffect(() => {
    if (phase !== 'dark') return undefined;
    let frame = 0;
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const pos = { ...target };
    const paint = () => {
      frame = 0;
      const k = reduced.current ? 1 : 0.2;
      pos.x += (target.x - pos.x) * k;
      pos.y += (target.y - pos.y) * k;
      const dark = layer.current?.querySelector<HTMLElement>('.lightless-dark');
      const candle = layer.current?.querySelector<HTMLElement>('.lightless-candle');
      if (dark) dark.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      if (candle) candle.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -26%)`;
      if (Math.abs(target.x - pos.x) > 0.4 || Math.abs(target.y - pos.y) > 0.4) frame = requestAnimationFrame(paint);
    };
    const onMove = (e: PointerEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      hold.current.move(e.clientX, e.clientY);
      if (!frame && document.visibilityState === 'visible') frame = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [phase]);

  // The real exit: hold the flame still.
  useEffect(() => {
    if (!holding) return undefined;
    const started = performance.now();
    const timer = setInterval(() => {
      if (hold.current.done(performance.now())) leave();
      else if (performance.now() - started > HOLD_EXIT_MS * 3) setHolding(false);
    }, 100);
    return () => clearInterval(timer);
  }, [holding]);

  // Optional blow exit: sample the level and leave on one sustained blow.
  useEffect(() => {
    if (mic !== 'listening') return undefined;
    const detect = createBlowDetector(blowSettingsFor(sensitivity));
    const timer = setInterval(() => {
      const current = micRef.current;
      if (!current) return;
      const level = current.level();
      // the meter shows how close the breath is to the line it must cross
      if (meter.current) meter.current.style.width = `${Math.min(100, (level / BLOW_THRESHOLD[sensitivity]) * 50)}%`;
      if (detect(level, performance.now())) leave();
    }, MIC_SAMPLE_MS);
    return () => clearInterval(timer);
  }, [mic, sensitivity]);

  async function startMic() {
    setMicProblem(undefined);
    setMic('starting');
    try {
      micRef.current = await openMic();
      setMic('listening');
      setWhisper('The ear trumpet is listening. Blow on your flame. Something beside it turns.');
    } catch (error) {
      micRef.current = undefined;
      setMic('off');
      setMicProblem(describeMicError(error));
    }
  }

  function trick(decoy: Decoy) {
    playCue(decoy.effect === 'snaps' ? 'snap' : decoy.effect === 'crumbles' ? 'paper' : 'breath_out', 0.5);
    playCue('giggles', 0.35, 450);
    setUsed((s) => new Set(s).add(decoy.id));
    // Owner: no clues before the first hint (90 s); until then a false exit only mocks you.
      setWhisper(stage >= 1 ? `${decoy.taunt} ${CLUES[(used.size + 1) % CLUES.length]}` : decoy.taunt);
  }

  if (phase === 'off') {
    return (
      <p className="lightless-entry">
        <button ref={enter} type="button" onClick={() => setPhase('notice')}>
          {ENTRY_LABEL[realmName] ?? 'Enter the Lightless Hour'}
        </button>
      </p>
    );
  }

  if (phase === 'notice') {
    return (
      <div className="lightless-notice panel" role="dialog" aria-modal="false" aria-labelledby="lightless-notice-title">
        <h2 id="lightless-notice-title">The Lightless Hour</h2>
        <p>
          {realmName} goes dark and your pointer becomes a candle. The way back to the light is hidden, and not every exit is
          real. If you are stuck, press Tab: a "Return to light" button is always there. Nothing you do here is recorded.
        </p>
        <div className="row">
          <button type="button" autoFocus onClick={() => setPhase('dark')}>
            Light my candle
          </button>
          <button ref={enter} type="button" onClick={() => setPhase('off')}>
            Not now
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={layer}
      className={`lightless-layer stage-${stage}${trumpetShown ? ' trumpet-shown' : ''}`}
      data-realm={realmName === 'Gilded Abyss' ? 'gilded' : 'clockspire'}
      data-testid="lightless"
      data-stage={stage}
      // The candle is always under the pointer, so pressing anywhere but a decoy holds your own flame.
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, .lightless-haunt')) return;
        hold.current.down(e.clientX, e.clientY, performance.now());
        setHolding(true);
      }}
      onPointerUp={() => {
        hold.current.up();
        setHolding(false);
      }}
      onPointerCancel={() => {
        hold.current.up();
        setHolding(false);
      }}
    >
      {/* Safety net: always the first stop for Tab and always exposed to assistive technology. */}
      <button type="button" className="lightless-keyboard-exit" onClick={leave}>
        Return to light
      </button>
      <div className="lightless-scene">
        {reveals.slice(0, 8).map((r, i) => {
          const p = revealPosition(i);
          return (
            <p key={r.id} className="lightless-reveal" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              {r.text}
            </p>
          );
        })}
        {DECOYS.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`lightless-decoy decoy-${d.id}${used.has(d.id) ? ` is-${d.effect}` : ''}`}
            style={{ left: `${d.x}%`, top: `${d.y}%` }}
            tabIndex={-1}
            onClick={() => trick(d)}
          >
            {d.label}
          </button>
        ))}
        {/* Owner: no hints at the start; the carved clue appears with the first hint (90 s). */}
        {stage >= 1 && (
          <p className="lightless-sigil" aria-hidden="true">
            {CLUES[0]}
          </p>
        )}
        {/* Owner: goofy, spooky things that wake in your light; none of them is a way out. */}
        <LightlessHaunts whisper={setWhisper} />
        <LightlessGlyphs realm={realmName === 'Gilded Abyss' ? 'gilded' : 'clockspire'} />
        <HiddenMic
          mic={mic}
          sensitivity={sensitivity}
          problem={micProblem}
          meter={meter}
          start={() => void startMic()}
          stop={() => {
            stopMic();
            setWhisper('The ear goes deaf again.');
          }}
          turn={() => {
            const next: BlowSensitivity = sensitivity === 'low' ? 'medium' : sensitivity === 'medium' ? 'high' : 'low';
            setSensitivity(next);
            setWhisper(next === 'high' ? 'The dial turns: it hears the softest breath now.' : next === 'low' ? 'The dial turns: only a strong breath will do.' : 'The dial settles in the middle.');
          }}
        />
      </div>
      <div className="lightless-dark" aria-hidden="true" />
      <div className={`lightless-candle${holding ? ' is-holding' : ''}`} aria-hidden="true" data-testid="lightless-flame">
        <span className="flame" />
        <span className="wax" />
      </div>
      <p className="lightless-whisper" aria-live="polite">
        {whisper}
        {stage >= 2 && hintFlash && <span className="lightless-caption"> Hold the flame to let it go out.</span>}
      </p>
      {stage >= 3 && (
        <button type="button" className="lightless-plain-exit" onClick={leave}>
          Return to light (the real way out)
        </button>
      )}
    </div>
  );
}

/**
 * Owner: the microphone is a thing to find, not a line of text. An old brass ear trumpet hides in the
 * dark; clicking it starts (or stops) the microphone. Only once it listens does a small brass dial
 * appear beside it, also hidden in the dark: each click turns the sensitivity one notch. The names
 * stay for screen readers and keyboards; nothing is recorded.
 */
function HiddenMic(props: {
  mic: 'off' | 'starting' | 'listening';
  sensitivity: BlowSensitivity;
  problem: string | undefined;
  meter: RefObject<HTMLSpanElement | null>;
  start: () => void;
  stop: () => void;
  turn: () => void;
}) {
  const { mic, sensitivity, problem, meter, start, stop, turn } = props;
  const label = { low: 'Low', medium: 'Medium', high: 'High (a soft breath)' }[sensitivity];
  return (
    <div className={`lightless-mic is-hidden-mic${mic === 'listening' ? ' is-listening' : ''}`}>
      {mic === 'listening' ? (
        <>
          <span className="visually-hidden" role="status">Listening, in this page only. Blow on your flame.</span>
          <button type="button" className="mic-trumpet" onClick={stop} title="The ear is listening">
            <EarTrumpet />
            <span className="visually-hidden">Stop the microphone</span>
          </button>
          <span className="lightless-meter" role="img" aria-label="Microphone level; past the line, the flame goes out">
            <span ref={meter} className="lightless-meter-fill" />
          </span>
          <button type="button" className="mic-dial" onClick={turn} title={`Sensitivity: ${label}`}>
            <svg viewBox="-20 -20 40 40" aria-hidden="true" focusable="false">
              <circle r="17" className="dial-rim" />
              <circle r="12" className="dial-face" />
              <line y2="-10" className="dial-needle" style={{ rotate: `${{ low: -60, medium: 0, high: 60 }[sensitivity]}deg` }} />
            </svg>
            <span className="visually-hidden">Sensitivity: {label}</span>
          </button>
        </>
      ) : (
        <button type="button" className="mic-trumpet" disabled={mic === 'starting'} onClick={start} title="An old ear trumpet">
          <EarTrumpet />
          <span className="visually-hidden">Use my microphone to blow out the flame (optional)</span>
        </button>
      )}
      {problem && (
        <span className="lightless-mic-problem" role="alert">
          {problem}
        </span>
      )}
    </div>
  );
}

/** The owner's recorded voice for each whisper (files in /voices/lightless/, cut from the owner's take). */
const RECORDED: Readonly<Record<string, string>> = {
  'Things hide all through the dark. Scroll down, and search with your flame.': 'lh_open',
  'Listen. Low on your left, an old brass ear trumpet glints. Breathe into it, and blow out your flame.': 'lh_trumpet_reveal',
  'The ear trumpet is listening. Blow on your flame. Something beside it turns.': 'lh_trumpet_on',
  'The ear goes deaf again.': 'lh_trumpet_off',
  'The dial turns: it hears the softest breath now.': 'lh_dial_high',
  'The dial turns: only a strong breath will do.': 'lh_dial_low',
  'The dial settles in the middle.': 'lh_dial_mid',
  'Tick: "That door was painted on. Try again."': 'lh_taunt_door',
  'The Null: "Switches belong to the living hours."': 'lh_taunt_switch',
  'Nyxara: "Another flame will not save you. Only yours."': 'lh_taunt_wick',
  'The flame is the door.': 'lh_clue_1',
  'What you carry, you can also let go.': 'lh_clue_2',
  'Hold your light still, and let it rest.': 'lh_clue_3',
  'The clock forgot which way the hours go.': 'lh_clock_1',
  'Tock. Tick. Tock-tock. It is guessing now.': 'lh_clock_2',
  'Every hand points to later.': 'lh_clock_3',
  'The sand will not fall while you watch it.': 'lh_hourglass_1',
  'It turns itself over. The hour never starts.': 'lh_hourglass_2',
  'A timer that only waits.': 'lh_hourglass_3',
  'Another flame lives a breath, then gives up. Only yours lasts.': 'lh_candle_1',
  'The spare candle remembers light for one second.': 'lh_candle_2',
  'The moth loved the light too much.': 'lh_moth_1',
  'Ash, and a little gold. It will be back.': 'lh_moth_2',
  'The key to the light. It fits nothing.': 'lh_key_1',
  'There is no lock in the dark. Only your flame.': 'lh_key_2',
  'It slips away. Keys here are shy.': 'lh_key_3',
  'Give it a try again.': 'lh_tease_try_again',
  'I thought you will find the way out. One more try and you will see the light.': 'lh_tease_one_more',
};
/** What the dark says while it teases you (every line has its recording). */
const TEASES = [
  'Give it a try again.',
  'Tick: "That door was painted on. Try again."',
  'I thought you will find the way out. One more try and you will see the light.',
  'Every hand points to later.',
  'The Null: "Switches belong to the living hours."',
  'A timer that only waits.',
  'Nyxara: "Another flame will not save you. Only yours."',
] as const;
/** The recorded files for a whisper, in order; a decoy's line is its taunt followed by a clue. */
function recordedFor(text: string): string[] {
  const t = text.trim();
  if (RECORDED[t]) return [RECORDED[t]];
  for (const [line, id] of Object.entries(RECORDED)) {
    if (t.startsWith(line) && t.length > line.length) {
      const rest = RECORDED[t.slice(line.length).trim()];
      if (rest) return [id, rest];
    }
  }
  return [];
}
let darkVoice: HTMLAudioElement | undefined;
function hushTheDark(): void {
  darkVoice?.pause();
  darkVoice = undefined;
  try { window.speechSynthesis?.cancel(); } catch { /* no speech */ }
}

/** Speaks a whisper: the owner's recording when there is one, else the browser's deepest, slowest voice. */
function speakInTheDark(text: string): void {
  if (typeof window === 'undefined' || navigator.webdriver) return;
  try { if (localStorage.getItem('entropy.story.sound') === 'off') return; } catch { /* storage off: speak */ }
  hushTheDark();
  const files = recordedFor(text);
  if (files.length && typeof Audio !== 'undefined') {
    const playFrom = (i: number) => {
      if (i >= files.length) return;
      const a = new Audio(`/voices/lightless/${files[i]}.mp3`);
      a.volume = 1;
      darkVoice = a;
      a.onended = () => { if (darkVoice === a) playFrom(i + 1); };
      a.onerror = () => { if (darkVoice === a && i === 0) synthInTheDark(text); };
      a.play().catch(() => { if (darkVoice === a && i === 0) synthInTheDark(text); });
    };
    playFrom(0);
    return;
  }
  synthInTheDark(text);
}

function synthInTheDark(text: string): void {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
  const voice =
    voices.find((v) => /david|george|daniel|guy|male|christopher|ryan/i.test(v.name)) ?? voices.find((v) => /uk|gb/i.test(v.lang)) ?? voices[0];
  synth.cancel(); // a new line hushes the last one
  // the speaker's name is shown, not said ("Tick: "That door…"" is spoken as "That door…")
  const words = text.replace(/^(Tick|The Null|Nyxara):\s*/, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
  const u = new SpeechSynthesisUtterance(words);
  if (voice) u.voice = voice;
  u.pitch = 0.1;
  u.rate = 0.72;
  u.volume = 0.9;
  synth.speak(u);
}

function EarTrumpet() {
  return (
    <svg viewBox="0 0 64 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="lh-brass" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f3d593" />
          <stop offset="0.5" stopColor="#b98a3c" />
          <stop offset="1" stopColor="#5a3f16" />
        </linearGradient>
      </defs>
      <path d="M4 20 C14 18 30 14 44 4 C50 1 60 6 60 20 C60 34 50 39 44 36 C30 26 14 22 4 22 Z" fill="url(#lh-brass)" stroke="#3a2810" strokeWidth="1.2" />
      <ellipse cx="56" cy="20" rx="4" ry="14" fill="#2a1d10" stroke="#c5a059" strokeWidth="1.2" />
      <circle cx="5" cy="21" r="3" fill="#c5a059" />
    </svg>
  );
}
