import type { TaskView } from '@entropy/core';
import { useEffect, useRef, useState } from 'react';
import { createBreathDetector, describeMicrophoneError, openMicrophone, TOO_NOISY, type Microphone, type Sensitivity } from './candle';
import './candle.css';
import { formatDate } from './format';

interface CandlePanelProps {
  /** Active tasks with a due date: the only tasks a default postponement applies to. */
  readonly eligible: readonly TaskView[];
  readonly live: boolean;
  /** Issues the same validated PostponeTask command for both blowing and clicking. */
  readonly postpone: (task: TaskView) => void;
}

/** Microphone setup: off, measuring the quiet room, waiting for a test blow, then armed. */
type Mic = 'off' | 'starting' | 'calibrating' | 'testing' | 'armed';
/** The flame: burning, guttering under a breath (cancellable), going out, out, or relighting. */
type Flame = 'lit' | 'gutter' | 'out' | 'smoke';

const CALIBRATE_MS = 1500;
const TEST_TIMEOUT_MS = 9000;
/** After a breath the flame gutters this long; "Keep it lit" cancels before anything is sent. */
const GUTTER_MS = 1300;
/** If the task's due date has not moved by now, the command was not accepted. */
const ACCEPT_WAIT_MS = 1500;
const RELIGHT_MS = 3200;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The Candle of the Last Hour: blow it out to postpone the chosen task by one day. The microphone is
 * optional and starts only after "Enable microphone". It first listens to the quiet room, then asks
 * for a test blow, and arms only when that worked. A breath makes the flame lean and gutter; you can
 * still keep it lit; then exactly one PostponeTask is sent, and the flame goes out with a trail of
 * smoke only once the task's due date has really moved. "Extinguish candle" does the same without a
 * microphone. Audio is analysed in this page and never recorded, stored or sent.
 */
export function CandlePanel({ eligible, live, postpone }: CandlePanelProps) {
  const [taskId, setTaskId] = useState('');
  const [mic, setMic] = useState<Microphone>();
  const [micState, setMicState] = useState<Mic>('off');
  const [sensitivity, setSensitivity] = useState<Sensitivity>('medium');
  const [flame, setFlame] = useState<Flame>('lit');
  const [status, setStatus] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const floor = useRef(0.01);
  const flatnessMin = useRef(0.12);
  const art = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLSpanElement>(null);
  const pending = useRef<{ id: string; dueAt: number | undefined; timer: ReturnType<typeof setTimeout> } | undefined>(undefined);
  const gutterTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const target = eligible.find((t) => t.id === taskId) ?? eligible[0];
  const refs = useRef({ target, live, postpone, flame, micState });
  refs.current = { target, live, postpone, flame, micState };

  // Send the postponement, then wait for the world to show it was accepted before the flame dies.
  const commit = (task: TaskView) => {
    if (!refs.current.live) {
      setFlame('lit');
      setStatus('The realm is read-only right now; the candle stays lit.');
      return;
    }
    const before = task.dueAt;
    postpone(task);
    const timer = setTimeout(() => {
      if (pending.current?.id !== task.id) return;
      pending.current = undefined;
      setFlame('lit');
      setStatus('The candle stayed lit: the postponement was not accepted.');
    }, ACCEPT_WAIT_MS);
    pending.current = { id: task.id, dueAt: before, timer };
  };

  // Accepted: the task's due date moved (or it left the list). Now it goes out, smokes, relights.
  useEffect(() => {
    const p = pending.current;
    if (!p) return undefined;
    const now = eligible.find((t) => t.id === p.id);
    if (now && now.dueAt === p.dueAt) return undefined;
    clearTimeout(p.timer);
    pending.current = undefined;
    setFlame('out');
    setStatus(now?.dueAt !== undefined ? `Blown out. "${now.title}" is now due ${formatDate(now.dueAt)}.` : 'Blown out. The task was postponed by a day.');
    // Not tied to this effect's cleanup: `eligible` is a new list on every render, which used to cancel it.
    setTimeout(() => setFlame((f) => (f === 'out' ? 'smoke' : f)), 500);
    return undefined;
  }, [eligible]);

  // An out candle always relights by itself, and "Relight candle" does it at once.
  useEffect(() => {
    if (flame !== 'out' && flame !== 'smoke') return undefined;
    const relight = setTimeout(() => setFlame('lit'), RELIGHT_MS);
    return () => clearTimeout(relight);
  }, [flame]);
  const relightNow = () => {
    setFlame('lit');
    setStatus('The candle burns again. Blow it out to postpone a task.');
  };

  // A breath (or the button) starts the gutter; the postponement goes out when it ends.
  const extinguish = (fromBreath: boolean) => {
    const task = refs.current.target;
    if (!task || refs.current.flame !== 'lit') return;
    setProblem(undefined);
    if (!fromBreath || reducedMotion()) {
      setFlame('out');
      commit(task);
      return;
    }
    setFlame('gutter');
    setStatus(`Your breath catches the flame. "${task.title}" will be postponed one day.`);
    gutterTimer.current = setTimeout(() => {
      gutterTimer.current = undefined;
      setFlame('out');
      commit(task);
    }, GUTTER_MS);
  };
  const keepLit = () => {
    if (gutterTimer.current) clearTimeout(gutterTimer.current);
    gutterTimer.current = undefined;
    setFlame('lit');
    setStatus('The flame steadies. Nothing was changed.');
  };

  // Microphone loop: calibrate, test, then listen. The flame leans with the level (style only, no re-render).
  useEffect(() => {
    if (!mic) return undefined;
    let frame = 0;
    let phaseStart = performance.now();
    const quiet: number[] = [];
    let testPeak = 0;
    const testFlat: number[] = [];
    let detector = createBreathDetector({ floor: floor.current, sensitivity, flatnessMin: flatnessMin.current });
    let lean = 0;
    const tick = () => {
      const now = performance.now();
      const s = mic.analyse();
      const state = refs.current.micState;
      const rel = Math.min(1, s.rms / Math.max(0.02, detector.threshold));
      lean += (rel - lean) * 0.25;
      art.current?.style.setProperty('--breath', lean.toFixed(3));
      if (meter.current) meter.current.style.width = `${Math.round(rel * 100)}%`;
      if (state === 'calibrating') {
        quiet.push(s.rms);
        if (now - phaseStart >= CALIBRATE_MS) {
          quiet.sort((a, b) => a - b);
          floor.current = quiet[Math.floor(quiet.length / 2)] ?? 0.01;
          if (floor.current > TOO_NOISY) {
            setProblem('The room is too noisy to hear a breath. Use "Extinguish candle" instead.');
            setMicState('off');
            mic.stop();
            setMic(undefined);
            return;
          }
          detector = createBreathDetector({ floor: floor.current, sensitivity, flatnessMin: 0.04 });
          setMicState('testing');
          setStatus('Now a short test: blow gently at the microphone, as if at a candle.');
          phaseStart = now;
        }
      } else if (state === 'testing') {
        if (s.rms >= detector.threshold) {
          testPeak = Math.max(testPeak, s.rms);
          testFlat.push(s.flatness);
        }
        if (detector.sample(s, now)) {
          testFlat.sort((a, b) => a - b);
          // Half the test blow's typical breathiness: your own breath sets the bar, voices fall below it.
          flatnessMin.current = Math.min(0.2, Math.max(0.04, (testFlat[Math.floor(testFlat.length / 2)] ?? 0.12) * 0.5));
          detector = createBreathDetector({ floor: floor.current, sensitivity, flatnessMin: flatnessMin.current });
          setMicState('armed');
          setStatus('Heard it. The candle is armed: blow it out to postpone the task.');
        } else if (now - phaseStart > TEST_TIMEOUT_MS) {
          setStatus(
            testPeak > 0
              ? 'That was too short or too soft. Try a longer, steadier blow, or raise the sensitivity.'
              : 'Nothing reached the microphone. Check it, raise the sensitivity, or use "Extinguish candle".',
          );
          phaseStart = now;
        }
      } else if (state === 'armed') {
        if (detector.sample(s, now) && refs.current.flame === 'lit') extinguish(true);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      art.current?.style.setProperty('--breath', '0');
    };
    // The loop reads the latest state through refs; it restarts only for a new microphone or sensitivity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mic, sensitivity]);

  // Stop the microphone when the panel unmounts.
  useEffect(() => () => mic?.stop(), [mic]);
  useEffect(() => () => {
    if (gutterTimer.current) clearTimeout(gutterTimer.current);
    if (pending.current) clearTimeout(pending.current.timer);
  }, []);

  async function enable() {
    setProblem(undefined);
    setMicState('starting');
    try {
      const opened = await openMicrophone();
      setMic(opened);
      setMicState('calibrating');
      setStatus('Listening to the room for a moment. Please stay quiet.');
    } catch (error) {
      setMicState('off');
      setProblem(describeMicrophoneError(error));
    }
  }

  function disable() {
    mic?.stop();
    setMic(undefined);
    setMicState('off');
    setStatus(undefined);
  }

  const out = flame === 'out' || flame === 'smoke';
  return (
    <section className="panel candle" aria-labelledby="candle-heading">
      <h2 id="candle-heading">The Candle of the Last Hour</h2>
      {eligible.length === 0 ? (
        <p className="empty">No active task with a due date to postpone.</p>
      ) : (
        <fieldset disabled={!live}>
          <legend className="visually-hidden">Postpone a task by one day</legend>
          <div className="row">
            <label htmlFor="candle-task">Task</label>
            <select id="candle-task" value={target?.id ?? ''} onChange={(e) => setTaskId(e.target.value)}>
              {eligible.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} (due {formatDate(t.dueAt!)})
                </option>
              ))}
            </select>
          </div>
          <div ref={art} className={`candle-art flame-${flame}${micState === 'armed' ? ' candle-armed' : ''}`} aria-hidden="true">
            <span className="candle-light" />
            <svg className="candle-svg" viewBox="0 0 120 220" focusable="false">
              <defs>
                <linearGradient id="cw-wax" x1="0" x2="1">
                  <stop offset="0" stopColor="#b9a887" />
                  <stop offset="0.35" stopColor="#efe3c6" />
                  <stop offset="0.7" stopColor="#d8c8a4" />
                  <stop offset="1" stopColor="#8f7f60" />
                </linearGradient>
                <radialGradient id="cw-pool" cx="0.5" cy="0.4" r="0.6">
                  <stop offset="0" stopColor="#fff6dc" />
                  <stop offset="1" stopColor="#d9c79c" />
                </radialGradient>
                <linearGradient id="cw-brass" x1="0" x2="1">
                  <stop offset="0" stopColor="#5a3f16" />
                  <stop offset="0.5" stopColor="#d4a957" />
                  <stop offset="1" stopColor="#5a3f16" />
                </linearGradient>
                <pattern id="cw-grain" width="6" height="9" patternUnits="userSpaceOnUse">
                  <path d="M0 4 Q3 2 6 4" stroke="rgba(120, 100, 70, 0.18)" strokeWidth="0.6" fill="none" />
                </pattern>
              </defs>
              {/* Brass holder */}
              <ellipse cx="60" cy="206" rx="46" ry="9" fill="url(#cw-brass)" />
              <rect x="30" y="192" width="60" height="12" rx="4" fill="url(#cw-brass)" />
              {/* Wax body with grain, and drips running down */}
              <path d="M36 92 Q36 88 40 87 L80 87 Q84 88 84 92 L84 194 L36 194 Z" fill="url(#cw-wax)" />
              <path d="M36 92 Q36 88 40 87 L80 87 Q84 88 84 92 L84 194 L36 194 Z" fill="url(#cw-grain)" />
              <path d="M40 90 C40 104 38 112 41 122 C43 128 46 124 46 116 C46 106 47 98 48 92 Z" fill="#f4ead2" opacity="0.95" />
              <path d="M70 90 C71 110 73 126 70 140 C68 148 64 146 64 136 C64 120 65 104 64 92 Z" fill="#f1e5c9" opacity="0.92" />
              <path d="M80 92 C82 100 83 106 81 110 C79 113 77 110 77 104 Z" fill="#efe2c4" />
              {/* Melted pool and wick */}
              <ellipse cx="60" cy="90" rx="22" ry="5" fill="url(#cw-pool)" />
              <ellipse cx="60" cy="89" rx="12" ry="2.5" fill="rgba(255, 240, 200, 0.7)" />
              <path className="candle-wick" d="M60 89 C60 84 61 81 59.5 77" stroke="#2a1d10" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              <circle className="candle-ember" cx="59.5" cy="77" r="1.6" fill="#ff8a3a" />
              {/* The flame: outer, inner, core, and licks rising off the tip */}
              <g className="candle-flame-g">
                <path className="flame-outer" d="M60 76 C46 64 50 44 60 18 C70 44 74 64 60 76 Z" fill="rgba(255, 150, 50, 0.78)" />
                <path className="flame-inner" d="M60 76 C51 66 54 50 60 32 C66 50 69 66 60 76 Z" fill="rgba(255, 214, 110, 0.95)" />
                <path className="flame-core" d="M60 76 C56 71 57 64 60 56 C63 64 64 71 60 76 Z" fill="#fffbe8" />
                <ellipse className="flame-blue" cx="60" cy="74" rx="4" ry="3" fill="rgba(90, 140, 255, 0.55)" />
                <path className="flame-lick lick-a" d="M60 22 C58 16 59 12 61 8 C62 13 62 17 60 22 Z" fill="rgba(255, 190, 90, 0.7)" />
                <path className="flame-lick lick-b" d="M58 30 C55 24 56 20 58 16 C59 21 59 26 58 30 Z" fill="rgba(255, 170, 70, 0.6)" />
              </g>
              {/* Smoke after it goes out */}
              <g className="candle-smoke">
                <path d="M60 76 C54 62 66 52 58 38 C52 26 64 18 58 4" stroke="rgba(210, 210, 220, 0.55)" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M61 74 C67 62 56 54 63 40 C68 30 58 20 64 8" stroke="rgba(190, 190, 205, 0.35)" strokeWidth="2" fill="none" strokeLinecap="round" />
              </g>
              <g className="candle-embers">
                <circle cx="58" cy="70" r="1.2" fill="#ffb060" />
                <circle cx="63" cy="66" r="1" fill="#ff9a40" />
                <circle cx="56" cy="62" r="0.9" fill="#ffc070" />
              </g>
            </svg>
          </div>
          {flame === 'gutter' && (
            <div className="row candle-cancel">
              <button type="button" onClick={keepLit}>
                Keep it lit (cancel)
              </button>
            </div>
          )}
          <div className="row">
            <button
              type="button"
              disabled={out || flame === 'gutter'}
              onClick={() => target && extinguish(false)}
              aria-label={`Postpone ${target?.title ?? ''} by one day`}
            >
              Extinguish candle
            </button>
            {out && !pending.current && (
              <button type="button" onClick={relightNow}>
                Relight candle
              </button>
            )}
            {mic ? (
              <button type="button" onClick={disable}>
                Turn microphone off
              </button>
            ) : (
              <button type="button" disabled={micState === 'starting'} onClick={() => void enable()}>
                Enable microphone
              </button>
            )}
          </div>
          {mic && (
            <div className="row candle-mic">
              <span className="candle-meter" role="img" aria-label="Microphone input level">
                <span ref={meter} className="candle-meter-fill" />
              </span>
              <label htmlFor="candle-sensitivity">Sensitivity</label>
              <select id="candle-sensitivity" value={sensitivity} onChange={(e) => setSensitivity(e.target.value as Sensitivity)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          )}
          {mic && (
            <p className="field-note candle-sensitivity-help">
              {sensitivity === 'low'
                ? 'Low: the flame is stubborn. Blow hard and steady. Best in a noisy room.'
                : sensitivity === 'high'
                  ? 'High: the flame is fragile. The softest breath puts it out.'
                  : 'Medium: a normal, gentle blow, as at a birthday candle.'}
            </p>
          )}
          <p className="note" role="status">
            {status ??
              (mic
                ? 'Listening locally. Nothing is recorded or sent.'
                : 'Blow the candle out to postpone the task by one day. Optional: enable the microphone; audio stays in this page and is never recorded.')}
          </p>
          {problem && (
            <p className="message error" role="alert">
              {problem}
            </p>
          )}
        </fieldset>
      )}
    </section>
  );
}
