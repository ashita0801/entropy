import { CharacterStage, createFrameSequencer, steps, type FrameSequencer, type FrameStep } from '@entropy/ui';
import { useEffect, useRef, useState } from 'react';
import tickArt from '../../assets/characters/cutouts/tick.webp';
import type { TickPersistentState, TickTransientReaction } from './entropyTheme';
import { playTickSound, setTickSound, tickSoundEnabled } from './tickSound';

/** The owner's 40 ordered motion studies, as registered web frames (feet on one line when perched). */
const FRAME_URLS = Object.entries(
  import.meta.glob<string>('../../assets/characters/tick-motion/*.webp', { eager: true, query: '?url', import: 'default' }),
)
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([, url]) => url);

export interface TickCompanionProps {
  /** From `selectTickCue`. Affects only light, pose and motion; never any task. */
  readonly persistentState: TickPersistentState;
  /** A brief acknowledgement layered over the persistent state; it never replaces it. */
  readonly transientReaction?: TickTransientReaction;
  /** False while the Threshold covers the scene: Tick is away, and flies in when it opens. */
  readonly present?: boolean;
  /** Tick's current approved line. When it changes, Tick opens his beak to say it. */
  readonly speakKey?: string;
  readonly className?: string;
}

const LABELS: Record<TickPersistentState, string> = {
  idle: 'at rest',
  alert: 'alert: a task is due soon',
  concerned: 'concerned: a task is overdue',
};

// Frame numbers are the study numbers (01..40) minus one.
const F = (n: number) => n - 1;
const REST = F(1);
const BLINK: FrameStep[] = [{ frame: F(38), ms: 120 }, { frame: REST, ms: 10 }];
const LOOK_ABOUT: FrameStep[] = [
  { frame: F(12), ms: 260 },
  { frame: F(13), ms: 1300 },
  { frame: F(15), ms: 220 },
  { frame: F(14), ms: 1300 },
  { frame: F(15), ms: 260 },
  { frame: REST, ms: 10 },
];
const GLANCE_UP: FrameStep[] = [{ frame: F(12), ms: 200 }, { frame: F(39), ms: 1700 }, { frame: REST, ms: 10 }];
const PREEN: FrameStep[] = [{ frame: F(40), ms: 1500 }, { frame: F(36), ms: 500 }, { frame: REST, ms: 10 }];
const RUFFLE: FrameStep[] = [...steps([F(2), F(3), F(4), F(3), F(2)], 90), { frame: REST, ms: 10 }];
const SPEAK: FrameStep[] = [...steps([F(16), F(17), F(18), F(19), F(20), F(19), F(17), F(16)], 85), { frame: REST, ms: 10 }];
const HAPPY: FrameStep[] = [
  ...steps([F(2), F(3), F(4)], 80),
  { frame: F(5), ms: 650 },
  ...steps([F(4), F(3), F(2)], 90),
  { frame: F(37), ms: 450 },
  { frame: REST, ms: 10 },
];
const ALERT: FrameStep[] = [{ frame: F(12), ms: 200 }, { frame: F(14), ms: 1600 }, { frame: F(15), ms: 250 }, { frame: REST, ms: 10 }];
const CONCERN: FrameStep[] = [{ frame: F(13), ms: 400 }, { frame: F(12), ms: 1400 }, { frame: REST, ms: 10 }];
/** One wingbeat: downstroke, climb, takeoff stroke, rising. */
const WINGBEAT = [F(22), F(23), F(7), F(8)];
const FLY_MS = 1700;

/**
 * Tick's flight around the screen: a copy of him flaps along a smooth loop through three random points
 * of the window and comes back to the perch (followed live, so scrolling never strands him). The perched
 * Tick is hidden meanwhile. Purely visual; nothing is recorded.
 */
/** Where Tick may sit after a flight (owner: he lands in different places, not always the same perch). */
const SEATS = '.realm-grid .panel, .place-stage .panel, .tick-speech, .world-plaque';

/** Tick's home spot on screen, without the seat offset he may be wearing. */
function homeRect(perch: HTMLElement) {
  const r = perch.getBoundingClientRect();
  return { left: r.left - Number(perch.dataset.dx || 0), top: r.top - Number(perch.dataset.dy || 0), width: r.width, height: r.height };
}

/** A visible panel edge to land on, or null for his home perch (about one time in three). */
function pickSeat(perch: HTMLElement): HTMLElement | null {
  if (Math.random() < 0.33) return null;
  const H = window.innerHeight;
  const w = perch.getBoundingClientRect().width;
  const seats = [...document.querySelectorAll<HTMLElement>(SEATS)].filter((el) => {
    if (el.parentElement?.closest('.panel')) return false;
    const r = el.getBoundingClientRect();
    return r.width > w + 40 && r.top > H * 0.2 && r.top < H * 0.88;
  });
  return seats[Math.floor(Math.random() * seats.length)] ?? null;
}

/** Screen point where his top-left goes when he sits on `seat` (feet on its top edge). */
function seatPoint(perch: HTMLElement, seat: HTMLElement | null, fx: number) {
  const h = homeRect(perch);
  if (!seat) return { x: h.left, y: h.top };
  const r = seat.getBoundingClientRect();
  return { x: r.left + 20 + fx * Math.max(0, r.width - h.width - 40), y: r.top - h.height + 4 };
}

function flyAround(perch: HTMLElement): Promise<void> {
  const start = perch.getBoundingClientRect();
  const seat = pickSeat(perch);
  const fx = Math.random();
  if (start.width === 0 || document.visibilityState !== 'visible') return Promise.resolve();
  const w = Math.min(start.width, 150);
  const flyer = document.createElement('img');
  flyer.className = 'tick-flyer';
  flyer.alt = '';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.src = FRAME_URLS[WINGBEAT[0]!]!;
  flyer.style.width = `${w}px`;
  document.body.appendChild(flyer);
  perch.style.visibility = 'hidden';
  const W = window.innerWidth;
  const H = window.innerHeight;
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  // a loop: out to one side, high across, back down: never through the very centre of the page text
  const left = Math.random() < 0.5;
  const mid = [
    { x: left ? rand(0.06, 0.25) * W : rand(0.6, 0.85) * W, y: rand(0.15, 0.4) * H },
    { x: rand(0.3, 0.65) * W, y: rand(0.05, 0.18) * H },
    { x: left ? rand(0.65, 0.88) * W : rand(0.08, 0.3) * W, y: rand(0.25, 0.55) * H },
  ];
  const DURATION = 7600;
  const t0 = performance.now();
  let frame = 0;
  const beat = window.setInterval(() => {
    frame = (frame + 1) % WINGBEAT.length;
    flyer.src = FRAME_URLS[WINGBEAT[frame]!]!;
    if (frame === 0) playTickSound('flap');
  }, 95);
  return new Promise((resolve) => {
    let lastX = start.left;
    const step = (now: number) => {
      // both ends followed live, so scrolling never strands him
      const from = perch.getBoundingClientRect();
      const to = seatPoint(perch, seat, fx);
      const pts = [{ x: from.left, y: from.top }, ...mid, to];
      const t = Math.min(1, (now - t0) / DURATION);
      // ease in and out, then a smooth curve through the points (Catmull-Rom)
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const seg = Math.min(pts.length - 2, Math.floor(e * (pts.length - 1)));
      const u = e * (pts.length - 1) - seg;
      const p0 = pts[Math.max(0, seg - 1)]!, p1 = pts[seg]!, p2 = pts[seg + 1]!, p3 = pts[Math.min(pts.length - 1, seg + 2)]!;
      const cr = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
      const x = cr(p0.x, p1.x, p2.x, p3.x);
      const y = cr(p0.y, p1.y, p2.y, p3.y);
      // the studies face left: flying right, he turns round
      const facingRight = x > lastX + 0.3;
      lastX = x;
      flyer.style.transform = `translate(${x}px, ${y}px) scaleX(${facingRight ? -1 : 1}) rotate(${facingRight ? 6 : -6}deg)`;
      if (t < 1) requestAnimationFrame(step);
      else {
        window.clearInterval(beat);
        // sit where he landed: an offset from his home perch, so he scrolls with the page
        const h = homeRect(perch);
        const end = seatPoint(perch, seat, fx);
        const dx = Math.round(end.x - h.left);
        const dy = Math.round(end.y - h.top);
        perch.dataset.dx = String(dx);
        perch.dataset.dy = String(dy);
        perch.style.translate = dx || dy ? `${dx}px ${dy}px` : '';
        perch.classList.toggle('tick-away-seat', Boolean(seat));
        flyer.remove();
        perch.style.visibility = '';
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tick, the clockwork raven. With motion allowed he is played from the owner's 40 motion studies:
 * he flies in and lands when the scene opens, then idles on his perch (blinks, looks about,
 * glances up, preens, ruffles), opens his beak for a new line, and fans his feathers after an
 * accepted completion. He never cycles the whole set. With reduced motion, or if a frame fails to
 * load, the canonical cutout stays still. Presentation only.
 */
export function TickCompanion({ persistentState, transientReaction = 'none', present = true, speakKey, className }: TickCompanionProps) {
  const acknowledging = transientReaction === 'acknowledged';
  // Tick's own sounds follow the one sound switch of the page (no separate "Tick's sounds" button).
  useEffect(() => {
    const sync = () => {
      const on = typeof localStorage !== 'undefined' && localStorage.getItem('entropy.story.sound') !== 'off';
      if (on !== tickSoundEnabled()) setTickSound(on);
    };
    sync();
    window.addEventListener('entropy-sound', sync);
    return () => window.removeEventListener('entropy-sound', sync);
  }, []);
  const [animated, setAnimated] = useState(() => !reducedMotion() && FRAME_URLS.length >= 40);
  const [phase, setPhase] = useState<'away' | 'flying' | 'perched'>(() => (present ? 'perched' : 'away'));
  const img = useRef<HTMLImageElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const player = useRef<FrameSequencer | undefined>(undefined);
  // A queued reaction wins over idle business; the idle loop picks it up at once.
  const queued = useRef<FrameStep[] | undefined>(undefined);

  useEffect(() => {
    if (!animated || !img.current) return undefined;
    player.current = createFrameSequencer(img.current, FRAME_URLS);
    player.current.show(REST);
    return () => player.current?.cancel();
  }, [animated]);

  const react = (seq: FrameStep[]) => {
    queued.current = seq;
    player.current?.cancel();
  };

  // Arrival: when the Threshold opens, a short flight in and a weighted landing.
  const wasPresent = useRef(present);
  useEffect(() => {
    const arriving = present && !wasPresent.current;
    wasPresent.current = present;
    if (!present) {
      setPhase('away');
      return undefined;
    }
    if (!arriving || !animated || !body.current || !player.current) {
      setPhase('perched');
      return undefined;
    }
    setPhase('flying');
    const p = player.current;
    const flaps = setInterval(() => playTickSound('flap'), 260);
    const beats: FrameStep[] = [];
    for (let i = 0; i < 4; i += 1) beats.push(...steps(WINGBEAT, 95));
    const flight = body.current.animate(
      [
        { transform: 'translate(70vw, -55vh) scale(0.55) rotate(-8deg)', opacity: 0 },
        { transform: 'translate(38vw, -32vh) scale(0.75) rotate(-5deg)', opacity: 1, offset: 0.35 },
        { transform: 'translate(8vw, -8vh) scale(0.95) rotate(-2deg)', offset: 0.8 },
        { transform: 'translate(0, -1.5rem) scale(1) rotate(3deg)' },
      ],
      { duration: FLY_MS, easing: 'cubic-bezier(0.3, 0.1, 0.4, 1)', fill: 'forwards' },
    );
    // Cancelling an animation rejects its promise; that is expected here.
    flight.finished.catch(() => undefined);
    let live = true;
    void (async () => {
      await p.play(beats);
      if (!live) return;
      clearInterval(flaps);
      await flight.finished.catch(() => undefined);
      if (!live || !body.current) return;
      // Brake and land: wings spread, drop onto the perch, crouch under the weight, fold.
      const land = body.current.animate(
        [{ transform: 'translate(0, -1.5rem) rotate(3deg)' }, { transform: 'translate(0, 3px) rotate(-1deg)', offset: 0.6 }, { transform: 'none' }],
        { duration: 650, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
      );
      land.finished.catch(() => undefined);
      await p.play([{ frame: F(26), ms: 300 }, { frame: F(5), ms: 180 }]);
      playTickSound('land');
      await p.play([{ frame: F(6), ms: 260 }, ...steps([F(4), F(3), F(2)], 90), { frame: REST, ms: 10 }]);
      await land.finished.catch(() => undefined);
      flight.cancel();
      land.cancel();
      playTickSound('rustle');
      if (live) setPhase('perched');
    })();
    return () => {
      live = false;
      clearInterval(flaps);
      flight.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present, animated]);

  // Idle life on the perch: blinks every few seconds, and now and then a bigger action.
  useEffect(() => {
    if (!animated || phase !== 'perched') return undefined;
    let live = true;
    let nextHop = Date.now() + 60_000 + Math.random() * 30_000;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      while (live) {
        const p = player.current;
        if (!p) return;
        if (queued.current) {
          const seq = queued.current;
          queued.current = undefined;
          await p.play(seq);
          continue;
        }
        await pause(2200 + Math.random() * 3200);
        if (!live || queued.current) continue;
        if (document.visibilityState !== 'visible') continue;
        // Every half minute or so he leaves the perch and flies a loop around the whole screen, then lands
        // back on it (owner: Tick is the one character with real motion; the old wandering crow is gone).
        if (Date.now() >= nextHop && body.current) {
          nextHop = Date.now() + 60_000 + Math.random() * 30_000;
          await p.play([{ frame: F(6), ms: 160 }, { frame: F(21), ms: 120 }]); // crouch, spring
          await flyAround(body.current);
          await p.play([{ frame: F(24), ms: 260 }, { frame: F(26), ms: 220 }, { frame: F(6), ms: 200 }, ...steps([F(4), F(3), F(2)], 90), { frame: REST, ms: 10 }]);
          playTickSound('land');
          continue;
        }
        const roll = Math.random();
        const seq = roll < 0.5 ? BLINK : roll < 0.68 ? LOOK_ABOUT : roll < 0.8 ? GLANCE_UP : roll < 0.9 ? RUFFLE : PREEN;
        await p.play(seq);
      }
    })();
    return () => {
      live = false;
    };
  }, [animated, phase]);

  // Completion: a brief fan of feathers and a chirp. Separate from the persistent state.
  const wasAck = useRef(acknowledging);
  useEffect(() => {
    const rising = acknowledging && !wasAck.current;
    wasAck.current = acknowledging;
    if (rising) {
      playTickSound('chirp');
      react(HAPPY);
    }
  }, [acknowledging]);

  // A task turning due or overdue: he turns to it.
  const lastState = useRef(persistentState);
  useEffect(() => {
    const changed = lastState.current !== persistentState;
    lastState.current = persistentState;
    if (changed && persistentState !== 'idle') react(persistentState === 'alert' ? ALERT : CONCERN);
  }, [persistentState]);

  // A new approved line: the beak opens to say it.
  const lastLine = useRef(speakKey);
  useEffect(() => {
    const changed = lastLine.current !== speakKey;
    lastLine.current = speakKey;
    if (changed && speakKey) react(SPEAK);
  }, [speakKey]);

  const alt = `Tick, the clockwork raven of blackened brass with a cyan lens eye and a glowing cyan mainspring, ${LABELS[persistentState]}${
    acknowledging ? ', and acknowledging a completed task' : ''
  }.`;
  return (
    <div
      className={['character', 'tick', `tick-${persistentState}`, acknowledging ? 'tick-acknowledged' : '', animated ? 'tick-framed' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      data-character="tick"
      data-state={persistentState}
      data-reaction={transientReaction}
      data-phase={phase}
    >
      <div ref={body} className="tick-body">
        {animated ? (
          <CharacterStage aura="rgba(0, 200, 230, 0.3)" rim="rgba(210, 180, 120, 0.4)" depth={0.8} motion="breathe">
            <img
              ref={img}
              className="tick-art tick-frame"
              src={FRAME_URLS[REST]}
              width={448}
              height={400}
              decoding="async"
              draggable={false}
              alt={alt}
              onError={() => setAnimated(false)}
            />
          </CharacterStage>
        ) : (
          <CharacterStage
            aura="rgba(0, 200, 230, 0.3)"
            rim="rgba(210, 180, 120, 0.45)"
            depth={0.8}
            motion="float"
            shimmer={tickArt}
            lights={[
              // Measured on cutouts/tick.webp: lens eye 20.4% / 7.1%, chest mainspring 26.9% / 44.6%.
              { x: 20.4, y: 7.1, size: 7, colour: '120, 235, 255', kind: 'blink', delay: 1.5, className: 'tick-eye', lid: { colour: '26, 24, 24', height: 4.5, width: 5 } },
              { x: 26.9, y: 44.6, size: 20, colour: '70, 170, 255', kind: 'pulse', className: 'tick-heart' },
            ]}
          >
            <img className="tick-art" src={tickArt} width={480} height={413} decoding="async" draggable={false} alt={alt} />
          </CharacterStage>
        )}
      </div>
    </div>
  );
}
