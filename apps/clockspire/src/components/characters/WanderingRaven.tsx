import { useEffect, useState, type CSSProperties } from 'react';
import { TickRig } from './TickRig';
import { playTickSound } from './tickSound';
import './tick.css';

/** Resting places at the edges of the screen (percent of the window), away from the controls. */
const SPOTS = [
  { x: 4, y: 30 },
  { x: 96, y: 16 },
  { x: 96, y: 58 },
  { x: 4, y: 64 },
  { x: 40, y: 10 },
] as const;
const FLIGHT_MS = 2200;
const LAND_MS = 750;
const FOLD_MS = 650;

type Phase = 'perched' | 'fly' | 'land' | 'fold';

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A small clockwork crow that wanders the Clockspire: it rests at the edge of the screen, then flies
 * to another resting place every so often, landing and folding its wings. Purely decorative:
 * hidden from assistive tech, never clickable, paused while the tab is hidden, still under reduced
 * motion. It reads and changes nothing.
 */
export function WanderingRaven() {
  const [spot, setSpot] = useState(0);
  const [phase, setPhase] = useState<Phase>('perched');
  const [facing, setFacing] = useState<'left' | 'right'>('left');
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    let current = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => {
      for (const timer of timers.splice(0)) clearTimeout(timer);
    };
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const rest = () => later(7000 + Math.random() * 7000, fly);
    function fly() {
      let next = Math.floor(Math.random() * SPOTS.length);
      if (next === current) next = (next + 1) % SPOTS.length;
      setFacing(SPOTS[next]!.x > SPOTS[current]!.x ? 'right' : 'left');
      current = next;
      setPhase('fly');
      setSpot(next);
      playTickSound('flap');
      later(FLIGHT_MS, () => setPhase('land'));
      later(FLIGHT_MS + LAND_MS * 0.55, () => playTickSound('land'));
      later(FLIGHT_MS + LAND_MS, () => setPhase('fold'));
      later(FLIGHT_MS + LAND_MS + FOLD_MS, () => {
        setPhase('perched');
        rest();
      });
    }
    // The first flight comes soon, so the crow is seen moving.
    later(2500, fly);
    const visibility = () => {
      const away = document.visibilityState === 'hidden';
      setHidden(away);
      clear();
      if (!away) {
        setPhase('perched');
        rest();
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clear();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  const at = SPOTS[spot]!;
  const style = { '--wx': String(at.x), '--wy': String(at.y) } as CSSProperties;
  return (
    <div
      className={['tick-wanderer', phase === 'fly' ? 'tw-flying' : '', `tw-face-${facing}`].filter(Boolean).join(' ')}
      style={style}
      aria-hidden="true"
      data-wander={phase}
    >
      <div className="tw-arc">
        <div className="tw-flip">
          <div className={['tick-rig', `tr-phase-${phase}`, hidden ? 'tr-paused' : ''].filter(Boolean).join(' ')}>
            <TickRig decorative />
          </div>
        </div>
      </div>
    </div>
  );
}
