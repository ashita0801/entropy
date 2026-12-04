import { playCue, setAmbientAttractor } from '@entropy/ui';
import { createFingerPath, DOT_LAYOUT, fingertip, type FingerStep, type Point } from './gesture/fingerPath';
import './gesture/finger.css';
import type { DrifterCue } from '@entropy/world';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createCatchController } from './handCatch';
import { startHandClient, type HandClient } from './handClient';
import { nearestDrifter } from './particles';
import { createPinchTracker, type PinchState } from './spike/pinch';
import { createSwipeTracker, OBSERVATORY_SWIPE_SETTINGS, palmSample, scrubIntent, type ScrubIntent, type SwipeDirection, type SwipeSettings } from './gesture/swipe';

interface HandOfTimeProps {
  readonly drifters: readonly DrifterCue[];
  readonly live: boolean;
  /** Called once per catch-and-release with the caught Drifter's task ID. Changes nothing itself. */
  readonly onCatch: (taskId: string) => void;
  /** Optional: an open-palm sideways swipe turns the viewed time (a view intent, never a command). */
  readonly onScrub?: (intent: ScrubIntent) => void;
  /** 'time' is the Observatory's version (owner): only the swipe that turns the days, no Drifters. */
  readonly purpose?: 'drifters' | 'time';
  /** For purpose 'time': the day the Observatory now shows, so the visitor sees each swipe land. */
  readonly viewing?: string;
}

type Phase = 'off' | 'loading' | 'tracking' | 'error';

const TIME_SWIPE: SwipeSettings = OBSERVATORY_SWIPE_SETTINGS;

/** Minimum gap between hand-model calls (about 20 Hz). */
const INFERENCE_INTERVAL_MS = 50;

/**
 * The Hand of Time (owner-approved signature interaction). Optional camera, started only after
 * "Enable camera"; frames are processed in this page with locally packaged MediaPipe files and are
 * never recorded or sent (the page CSP also blocks MediaPipe's metrics upload).
 * Open palm points at a Drifter (by horizontal position), pinch catches it, releasing the pinch
 * opens the same choice panel as a click. Mouse, touch and keyboard remain fully equivalent.
 */
export function HandOfTime({ drifters, live, onCatch, onScrub, purpose = 'drifters', viewing }: HandOfTimeProps) {
  const forTime = purpose === 'time';
  const [phase, setPhase] = useState<Phase>('off');
  const [turning, setTurning] = useState<SwipeDirection>();
  const onScrubRef = useRef(onScrub);
  onScrubRef.current = onScrub;
  const [problem, setProblem] = useState<string>();
  const [hand, setHand] = useState<PinchState>('none');
  const [pointedId, setPointedId] = useState<string>();
  const [heldId, setHeldId] = useState<string>();
  const video = useRef<HTMLVideoElement>(null);
  const section = useRef<HTMLElement>(null);
  const stopRef = useRef<() => void>(() => undefined);
  // The finger layer covers the page; Esc always turns the camera off (the layer says so).
  useEffect(() => {
    if (!forTime || phase !== 'tracking') return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') stopRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forTime, phase]);
  // The Observatory's finger line (owner): a full-screen layer with the three dots and the drawn line.
  const fingerLayer = useRef<HTMLDivElement>(null);
  const fingerCanvas = useRef<HTMLCanvasElement>(null);
  const drifterRef = useRef(drifters);
  drifterRef.current = drifters;
  const onCatchRef = useRef(onCatch);
  onCatchRef.current = onCatch;
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => () => stopRef.current(), []);

  // Light up the Drifter card the hand points at (presentation only; nothing is selected).
  useEffect(() => {
    if (!pointedId) return undefined;
    const card = document.querySelector<HTMLElement>(`button.drifter[data-task-id="${CSS.escape(pointedId)}"]`);
    card?.classList.add('drifter-pointed');
    return () => card?.classList.remove('drifter-pointed');
  }, [pointedId]);

  /** Paints the fingertip, the line being drawn and which dot is touched (no React render per frame). */
  function drawFinger(step: FingerStep, tip: Point | undefined) {
    const layer = fingerLayer.current;
    const canvas = fingerCanvas.current;
    if (!layer || !canvas) return;
    layer.dataset.phase = step.phase;
    layer.dataset.over = step.over ?? '';
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Owner (Observatory camera lag): a full-screen canvas at 2x pixels with blur shadows was redrawn 20
    // times a second. One device pixel per CSS pixel is plenty for a glowing line.
    const dpr = 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // the line since the centre was touched: gold, glowing, so you see it grow
    if (step.trail.length > 1) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.shadowColor = 'rgba(255, 214, 120, 0.9)';
      g.shadowBlur = 10;
      g.strokeStyle = step.direction ? '#fff1c4' : '#f3c86a';
      g.lineWidth = step.direction ? 9 : 6;
      g.beginPath();
      step.trail.forEach((p, i) => (i ? g.lineTo(p.x * w, p.y * h) : g.moveTo(p.x * w, p.y * h)));
      g.stroke();
    }
    // the fingertip itself: a bright ring exactly where the camera sees it
    if (tip) {
      g.shadowBlur = 8;
      g.shadowColor = 'rgba(127, 233, 255, 0.95)';
      g.strokeStyle = '#bff4ff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(tip.x * w, tip.y * h, 14, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(tip.x * w, tip.y * h, 4, 0, Math.PI * 2);
      g.fill();
    }
  }

  async function start() {
    setProblem(undefined);
    setPhase('loading');
    let stream: MediaStream | undefined;
    let client: HandClient | undefined;
    let running = true;
    const element = video.current!;
    // While the camera and model start, the realm's dust gathers loosely at this panel, so the wait
    // reads as light arriving rather than a stall. The model loads in a worker, so this keeps moving.
    const panel = section.current?.querySelector('button')?.getBoundingClientRect();
    if (panel) setAmbientAttractor({ x: panel.left + panel.width / 2, y: panel.top + panel.height / 2, pose: 'open' });
    const abort = () => {
      running = false;
      setAmbientAttractor(undefined);
      client?.close();
      for (const track of stream?.getTracks() ?? []) track.stop();
      element.srcObject = null;
    };
    stopRef.current = () => {
      abort();
      setPhase('off');
    };
    try {
      // Absolute, so the worker resolves the model files from the same folder as the page does.
      const base = new URL(`${import.meta.env.BASE_URL}mediapipe`, document.baseURI).href;
      // Camera and model start together instead of one after the other.
      const [camera, model] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: { ideal: 30, max: 30 }, facingMode: 'user' }, audio: false }),
        startHandClient(base),
      ]).catch((error: unknown) => {
        abort();
        throw error;
      });
      stream = camera;
      client = model;
      if (!running) {
        abort();
        return;
      }
      element.srcObject = stream;
      await element.play();
      const tracker = createPinchTracker({ enterRatio: 0.35, exitRatio: 0.5, debounceFrames: 2, smoothing: 0.5 });
      const catcher = createCatchController((point) => nearestDrifter(point, performance.now()));
      // Owner (2026-12-04): in the Observatory the swipe did not register. A real sideways sweep is
      // slower and shorter than the proposed defaults, and the hand model often reads a moving open
      // hand as a pinch or loses it for a frame. The Observatory's swipe is therefore more forgiving;
      // the Drifter Grounds keep the defaults (there a pinch must never scrub).
      const swiper = createSwipeTracker(forTime ? TIME_SWIPE : undefined);
      let turningTimer: ReturnType<typeof setTimeout> | undefined;
      let lastTime = -1;
      let lastInference = -Infinity;
      let busy = false;
      let frame = 0;
      const stop = () => {
        if (!running) return;
        cancelAnimationFrame(frame);
        abort();
        setPhase('off');
        setHand('none');
        setPointedId(undefined);
        setHeldId(undefined);
      };
      stopRef.current = stop;
      setPhase('tracking');
      setAmbientAttractor(undefined);
      const finger = createFingerPath();
      let lastBuzz = 0;
      let lastTip: Point | undefined;
      const handle = (landmarks: Parameters<typeof tracker.update>[0]) => {
        if (!running) return;
        if (forTime) {
          // Owner 2026-12-04: one fingertip and a line you can see and hear, instead of a palm swipe.
          const tip = fingertip(landmarks);
          const at = performance.now();
          const result = finger.update(tip, at, window.innerWidth, window.innerHeight);
          drawFinger(result, tip);
          if (result.phase === 'armed' && result.trail.length === 1) playCue('tap', 0.5, 0, 300);
          // a soft tick while the line grows, so you hear that it is drawing
          if (result.phase === 'armed' && tip && lastTip && Math.hypot(tip.x - lastTip.x, tip.y - lastTip.y) > 0.012 && at - lastBuzz > 130) {
            lastBuzz = at;
            playCue('tick', 0.22, 0, 120);
          }
          lastTip = tip;
          if (result.direction) {
            playCue(result.direction === 'forward' ? 'bell' : 'retrieve', 0.5, 0, 600);
            onScrubRef.current?.(scrubIntent(result.direction));
            setTurning(result.direction);
            clearTimeout(turningTimer);
            turningTimer = setTimeout(() => setTurning(undefined), 1200);
          }
          setHand(tip ? 'open' : 'none');
          return;
        }
        const { state } = tracker.update(landmarks);
        const list = drifterRef.current;
        // Palm centre (landmark 9), mirrored so moving your hand right moves right on screen.
        const palm = landmarks?.[9];
        const point = palm ? { x: (1 - palm.x) * window.innerWidth, y: palm.y * window.innerHeight } : undefined;
        setAmbientAttractor(point && { ...point, pose: state === 'pinch' ? 'pinch' : 'open' });
        // Point at the real Drifter card nearest the hand (by its task ID), not a hidden strip.
        const { pointed, held, caught } = catcher.step(
          { state, point },
          list.map((d) => d.taskId),
        );
        if (caught !== undefined && liveRef.current) onCatchRef.current(caught);
        // Swipe to scrub time: open palm only, so it never competes with a catch.
        const sample = palmSample(landmarks, forTime ? false : state === 'pinch', performance.now());
        // In the Observatory a frame without a hand is skipped, not a reset: fast sweeps blur for a frame.
        const swipe = onScrubRef.current && (sample || !forTime) ? swiper.update(sample) : undefined;
        if (swipe) {
          onScrubRef.current?.(scrubIntent(swipe));
          setTurning(swipe);
          clearTimeout(turningTimer);
          turningTimer = setTimeout(() => setTurning(undefined), 900);
        }
        setHand(state);
        setPointedId(pointed);
        setHeldId(held);
      };
      const step = () => {
        if (!running) return;
        const now = performance.now();
        // One frame in flight at a time, at most about 20 per second; the dust glides between answers.
        if (!busy && document.visibilityState === 'visible' && element.currentTime !== lastTime && now - lastInference >= INFERENCE_INTERVAL_MS) {
          lastTime = element.currentTime;
          lastInference = now;
          busy = true;
          model
            .detect(element, now)
            .then(handle, () => handle(undefined))
            .finally(() => {
              busy = false;
            });
        }
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    } catch (error) {
      abort();
      setPhase('error');
      setProblem(describeCameraError(error, forTime));
    }
  }
  // Only name a target that is still a real Drifter; a stale or unresolved ID never reaches the visitor.
  const title = (id: string | undefined): string | undefined => {
    const found = id === undefined ? undefined : drifters.find((d) => d.taskId === id)?.title;
    return found !== undefined && found.trim() !== '' ? found : undefined;
  };
  const heldTitle = title(heldId);
  const pointedTitle = title(pointedId);
  const status =
    phase === 'tracking'
      ? hand === 'none'
        ? forTime
          ? 'Show one hand to the camera and point with your index finger.'
          : 'Show one hand to the camera.'
        : forTime
          ? 'Finger found. Touch the middle dot, then draw a line to the right or left dot.'
          : heldTitle
          ? `Holding the Drifter of "${heldTitle}". Open your hand to choose what happens.`
          : pointedTitle
            ? `Open palm near "${pointedTitle}". Pinch to catch it.`
            : drifters.length === 0
              ? 'No Drifters to catch.'
              : 'Move your open hand towards a Drifter.'
      : phase === 'loading'
        ? 'Starting your camera and the finger tracker. The first time can take up to 10 seconds; please wait.'
        : 'Camera off.';
  return (
    <section ref={section} className={`panel hand-of-time${forTime ? ' hand-of-time-time' : ''}`} aria-labelledby={forTime ? 'hand-time-heading' : 'hand-heading'}>
      {forTime ? (
        <>
          <h2 id="hand-time-heading">Turn time with your hand</h2>
          <p className="note">
            Optional. Use your camera to move through the days with a wave of your hand.
          </p>
          <ol className="hand-steps">
            <li>Press <b>Use my camera</b>. Your browser asks for permission: choose <b>Allow</b>.</li>
            <li>Point one index finger at the camera. A ring shows where your fingertip is; three dots appear.</li>
            <li>Touch the <b>middle dot</b>, then draw a line to the <b>right dot</b> for one day forward, or to the <b>left dot</b> for one day back.</li>
          </ol>
          <p className="note hand-privacy">The video stays on this computer. It is never recorded or sent anywhere. No camera? Use the buttons below or the slider.</p>
        </>
      ) : (
        <>
          <h2 id="hand-heading">Hand of Time</h2>
          <p className="note">
            Optional. The realm's light gathers around your hand. Move your open palm towards a Drifter card, pinch to catch it,
            open your hand to choose what happens. Video stays in this page and is never recorded. Every Drifter can also be
            caught with a click, tap or keyboard.
          </p>
        </>
      )}
      <div className="row">
        {phase === 'tracking' || phase === 'loading' ? (
          <button type="button" onClick={() => stopRef.current()}>
            Turn camera off
          </button>
        ) : (
          <button type="button" disabled={!live && !forTime} onClick={() => void start()}>
            {forTime ? 'Use my camera' : 'Enable camera'}
          </button>
        )}
      </div>
      <p className="hand-status" role="status" data-hand={hand}>
        {status}
        {turning && phase === 'tracking' && <strong className="hand-turning"> {turning === 'forward' ? 'Turning forward' : 'Turning back'}</strong>}
      </p>
      {forTime && viewing && (
        <p className={`hand-viewing${turning ? ' is-turning' : ''}`} aria-live="polite">
          Now showing: <strong>{viewing}</strong>
        </p>
      )}
      {onScrub && !forTime && (
        <p className="note">Swipe an open palm left or right to turn the Observatory one day. The slider and its arrow keys do the same.</p>
      )}
      {pointedTitle && phase === 'tracking' && (
        <ul className="hand-targets" aria-hidden="true">
          {drifters.map((d) => (
            <li key={d.taskId} className={d.taskId === heldId ? 'held' : d.taskId === pointedId ? 'pointed' : ''}>
              {d.title}
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p className="message error" role="alert">
          {problem}
        </p>
      )}
      {phase === 'loading' && <span className="hand-loading" aria-hidden="true" />}
      <video ref={video} className="hand-video" playsInline muted aria-hidden="true" />
      {/* The finger layer: three dots across the screen, arrows naming each way, and the line you draw. */}
      {/* Owner 2026-12-04: rendered on <body>, so it covers the whole screen. Inside the panel it sat on top of the steps. */}
      {forTime && phase === 'tracking' && createPortal(
        <div ref={fingerLayer} className={`finger-layer${turning ? ` is-${turning}` : ''}`} aria-hidden="true" data-phase="searching">
          <canvas ref={fingerCanvas} className="finger-canvas" />
          {(['left', 'centre', 'right'] as const).map((name) => (
            <span key={name} className={`finger-dot finger-dot-${name}`} style={{ left: `${DOT_LAYOUT[name].x * 100}%`, top: `${DOT_LAYOUT[name].y * 100}%` }} />
          ))}
          <span className="finger-label finger-label-left" style={{ left: `${DOT_LAYOUT.left.x * 100}%`, top: `${DOT_LAYOUT.left.y * 100}%` }}>
            ◀ One day back
          </span>
          <span className="finger-label finger-label-centre" style={{ left: `${DOT_LAYOUT.centre.x * 100}%`, top: `${DOT_LAYOUT.centre.y * 100}%` }}>
            Start here
          </span>
          <span className="finger-label finger-label-right" style={{ left: `${DOT_LAYOUT.right.x * 100}%`, top: `${DOT_LAYOUT.right.y * 100}%` }}>
            One day forward ▶
          </span>
          {viewing && <span className="finger-viewing">Now showing: {viewing}</span>}
        </div>,
        document.body,
      )}
    </section>
  );
}

function describeCameraError(error: unknown, forTime = false): string {
  if (forTime && error instanceof DOMException) {
    if (error.name === 'NotAllowedError')
      return 'The camera was not allowed. To try again, allow the camera in your browser (the icon beside the address), then press Use my camera. Or use the buttons below.';
    if (error.name === 'NotFoundError') return 'No camera was found. Use the buttons below or the slider to move through the days.';
  }
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Camera permission was denied. Catch Drifters with a click, tap or keyboard instead.';
    if (error.name === 'NotFoundError') return 'No camera was found. Catch Drifters with a click, tap or keyboard instead.';
    if (error.name === 'NotReadableError') return 'The camera is in use by another application.';
  }
  return `The camera or hand model could not start: ${error instanceof Error ? error.message : String(error)}`;
}
