import { useEffect, useState, type CSSProperties } from 'react';
import './moth.css';

/** Resting places near the edges of the treasury (percent of the window), away from the controls. */
const SPOTS = [
  { x: 5, y: 26 },
  { x: 95, y: 14 },
  { x: 96, y: 62 },
  { x: 4, y: 70 },
  { x: 58, y: 8 },
] as const;
const FLIGHT_MS = 2600;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Morvex's familiar: a coin moth of hammered gold that wanders the treasury. It rests on a ledge
 * with its wings slowly opening and closing, then flutters to another resting place, trailing gold
 * dust. Purely decorative: hidden from assistive tech, never clickable, paused while the tab is
 * hidden, still under reduced motion. It reads and changes nothing.
 */
export function GildedMoth() {
  const [spot, setSpot] = useState(0);
  const [flying, setFlying] = useState(false);
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    let current = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => {
      for (const timer of timers.splice(0)) clearTimeout(timer);
    };
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const rest = () => later(6000 + Math.random() * 7000, fly);
    function fly() {
      let next = Math.floor(Math.random() * SPOTS.length);
      if (next === current) next = (next + 1) % SPOTS.length;
      setFacing(SPOTS[next]!.x > SPOTS[current]!.x ? 'right' : 'left');
      current = next;
      setFlying(true);
      setSpot(next);
      later(FLIGHT_MS, () => {
        setFlying(false);
        rest();
      });
    }
    later(2000, fly);
    const visibility = () => {
      const away = document.visibilityState === 'hidden';
      setHidden(away);
      clear();
      if (!away) {
        setFlying(false);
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
  return (
    <div
      className={['gilded-moth', flying ? 'gm-flying' : '', `gm-face-${facing}`, hidden ? 'gm-paused' : ''].filter(Boolean).join(' ')}
      style={{ '--wx': String(at.x), '--wy': String(at.y) } as CSSProperties}
      aria-hidden="true"
      data-wander={flying ? 'fly' : 'rest'}
    >
      <div className="gm-arc">
        <svg className="gm-svg" viewBox="-60 -50 120 100" focusable="false" aria-hidden="true">
          <defs>
            <linearGradient id="gm-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0b8" />
              <stop offset="0.35" stopColor="#e3b24f" />
              <stop offset="0.75" stopColor="#9c6a1f" />
              <stop offset="1" stopColor="#5a3a10" />
            </linearGradient>
            <radialGradient id="gm-eye" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.4" stopColor="#ff8a4a" />
              <stop offset="1" stopColor="#7a1d10" />
            </radialGradient>
          </defs>
          {/* Far wings (behind the body), then the body, then the near wings. */}
          <g className="gm-wing gm-wing-back">
            <path d="M0,-4 C-18,-40 -54,-40 -52,-14 C-50,2 -22,6 0,2 Z" fill="url(#gm-gold)" opacity="0.65" />
          </g>
          <path className="gm-trail" d="M2,8 C10,22 4,34 -6,44" stroke="rgba(255, 210, 110, 0.35)" strokeWidth="1.2" fill="none" />
          <g className="gm-body">
            <ellipse cx="0" cy="4" rx="5" ry="17" fill="#2a1a08" stroke="#c99a3e" strokeWidth="1.2" />
            <path d="M-4,-2 H4 M-4.5,5 H4.5 M-4,12 H4" stroke="#e3b24f" strokeWidth="1" />
            <circle cx="0" cy="-14" r="5.5" fill="#2a1a08" stroke="#c99a3e" strokeWidth="1.2" />
            <circle cx="-2" cy="-15" r="1.6" fill="url(#gm-eye)" />
            <circle cx="2.2" cy="-15" r="1.6" fill="url(#gm-eye)" />
            <path d="M-2,-19 C-6,-28 -12,-30 -15,-27 M2,-19 C6,-28 12,-30 15,-27" stroke="#c99a3e" strokeWidth="1" fill="none" />
          </g>
          <g className="gm-wing gm-wing-front">
            <path d="M0,-4 C18,-40 54,-40 52,-14 C50,2 22,6 0,2 Z" fill="url(#gm-gold)" stroke="#fff0b8" strokeWidth="0.6" />
            <path d="M0,3 C16,10 34,22 26,36 C18,44 6,30 0,14 Z" fill="url(#gm-gold)" stroke="#fff0b8" strokeWidth="0.6" />
            {/* A coin stamped into each wing: Morvex's mark. */}
            <circle cx="30" cy="-18" r="7" fill="none" stroke="#5a3a10" strokeWidth="1.4" />
            <path d="M30,-23 V-13 M27,-20 H33 M27,-16 H33" stroke="#5a3a10" strokeWidth="1" />
            <circle cx="15" cy="22" r="3.5" fill="none" stroke="#5a3a10" strokeWidth="1" />
          </g>
          <g className="gm-wing gm-wing-front gm-mirror">
            <path d="M0,-4 C-18,-40 -54,-40 -52,-14 C-50,2 -22,6 0,2 Z" fill="url(#gm-gold)" stroke="#fff0b8" strokeWidth="0.6" />
            <path d="M0,3 C-16,10 -34,22 -26,36 C-18,44 -6,30 0,14 Z" fill="url(#gm-gold)" stroke="#fff0b8" strokeWidth="0.6" />
            <circle cx="-30" cy="-18" r="7" fill="none" stroke="#5a3a10" strokeWidth="1.4" />
            <path d="M-30,-23 V-13 M-33,-20 H-27 M-33,-16 H-27" stroke="#5a3a10" strokeWidth="1" />
            <circle cx="-15" cy="22" r="3.5" fill="none" stroke="#5a3a10" strokeWidth="1" />
          </g>
        </svg>
        <span className="gm-dust" />
      </div>
    </div>
  );
}
