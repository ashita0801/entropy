import { useId, type CSSProperties } from 'react';

/**
 * Tick's body as a layered 2D rig in SVG: every part that moves is its own group with its own
 * pivot (see tick.css), so the head turns on the neck, the beak opens on its hinge, each wing
 * feather fans from the shoulder and the legs fold for flight. Drawn facing left, perched on a
 * brass bracket of the Clockspire. Purely presentational: the parent decides the phase and state.
 */

/** One feather pointing along +x from its quill, length `l`, half-width `w`. */
function feather(l: number, w: number): string {
  return `M0,-${w * 0.45} C${l * 0.3},-${w} ${l * 0.72},-${w * 0.85} ${l},0 C${l * 0.74},${w * 0.62} ${l * 0.3},${w * 0.85} 0,${w * 0.45} Z`;
}

/** A gear outline around (cx, cy). */
function gear(cx: number, cy: number, r: number, teeth: number): string {
  const points: string[] = [];
  for (let i = 0; i < teeth * 2; i += 1) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.78;
    points.push(`${(cx + Math.cos(a0) * rr).toFixed(2)},${(cy + Math.sin(a0) * rr).toFixed(2)}`);
    points.push(`${(cx + Math.cos(a1) * rr).toFixed(2)},${(cy + Math.sin(a1) * rr).toFixed(2)}`);
  }
  return `M${points.join(' L')} Z`;
}

const PRIMARIES = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ i, d: feather(92 - i * 6, 7.5 - i * 0.25) }));
const TAIL = [
  { a: 22, l: 62 },
  { a: 28, l: 70 },
  { a: 34, l: 76 },
  { a: 40, l: 70 },
  { a: 46, l: 62 },
].map((t) => ({ ...t, d: feather(t.l, 8.5) }));
const CHEST_GEAR = gear(112, 122, 8.6, 10);
const HEAD_GEAR = gear(101.5, 50, 3.4, 8);

function Wing({ ids, far = false }: { ids: Record<string, string>; far?: boolean }) {
  return (
    <g className={far ? 'tr-wing tr-wing-far' : 'tr-wing tr-wing-near'}>
      <g className="tr-primaries">
        {PRIMARIES.map(({ i, d }) => (
          <g key={i} className="tr-f" style={{ '--i': i } as CSSProperties}>
            <path d={d} fill={`url(#${ids.feather})`} stroke="rgba(150, 165, 185, 0.28)" strokeWidth="0.6" />
            <path d={`M2,0 L${(92 - i * 6) * 0.9},0`} stroke={i % 2 ? 'rgba(176, 138, 74, 0.5)' : 'rgba(150, 165, 185, 0.35)'} strokeWidth="0.55" />
          </g>
        ))}
      </g>
      {/* Coverts: the shoulder of the wing, scaled and plated. */}
      <path
        className="tr-coverts"
        d="M123,82 C141,79 160,91 173,112 C161,119 146,121 132,115 C121,107 117,92 123,82 Z"
        fill={`url(#${ids.steel})`}
        stroke="rgba(160, 178, 200, 0.3)"
        strokeWidth="0.7"
      />
      <path d="M123,82 C141,79 160,91 173,112 C161,119 146,121 132,115 C121,107 117,92 123,82 Z" fill={`url(#${ids.scales})`} />
      <path d="M127,88 C140,90 154,100 164,113" stroke={`url(#${ids.brass})`} strokeWidth="1.1" fill="none" opacity="0.75" />
      <circle cx="133" cy="91" r="1" fill={`url(#${ids.brass})`} />
      <circle cx="146" cy="98" r="1" fill={`url(#${ids.brass})`} />
      <circle cx="157" cy="107" r="1" fill={`url(#${ids.brass})`} />
    </g>
  );
}

function Leg({ dx, ids, far = false }: { dx: number; ids: Record<string, string>; far?: boolean }) {
  const steel = far ? '#2a2f37' : '#4a525e';
  return (
    <g className={far ? 'tr-leg tr-leg-far' : 'tr-leg tr-leg-near'} transform={`translate(${dx} 0)`}>
      <path d="M115,148 C111,157 113,164 120,166 C127,166 133,160 132,151 Z" fill={far ? '#14171c' : '#1d2128'} />
      <path d="M122,163 L120,175" stroke={steel} strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="121.3" cy="168" r="1.7" fill={`url(#${ids.brass})`} />
      <g stroke={steel} strokeWidth="2.1" strokeLinecap="round" fill="none">
        <path d="M120,175 C114,174 110,176 108.5,180" />
        <path d="M120,175 C117,176.5 115.5,179 115.5,182" />
        <path d="M120,175 C125,175 128,177 129,180.5" />
      </g>
      <g fill={`url(#${ids.brass})`}>
        <circle cx="108.6" cy="180.2" r="0.9" />
        <circle cx="115.5" cy="182.1" r="0.9" />
        <circle cx="129" cy="180.6" r="0.9" />
      </g>
    </g>
  );
}

export function TickRig({ label, decorative = false }: { label?: string; decorative?: boolean }) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ids = {
    steel: `tr-steel-${raw}`,
    feather: `tr-feather-${raw}`,
    brass: `tr-brass-${raw}`,
    beak: `tr-beak-${raw}`,
    lens: `tr-lens-${raw}`,
    heart: `tr-heart-${raw}`,
    scales: `tr-scales-${raw}`,
  };
  return (
    <svg
      className="tick-rig-svg"
      viewBox="0 0 240 200"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
      focusable="false"
      overflow="visible"
    >
      <defs>
        <linearGradient id={ids.steel} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#3a414c" />
          <stop offset="0.45" stopColor="#1f242b" />
          <stop offset="1" stopColor="#0d0f13" />
        </linearGradient>
        <linearGradient id={ids.feather} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#262b33" />
          <stop offset="0.6" stopColor="#171a20" />
          <stop offset="1" stopColor="#0b0d10" />
        </linearGradient>
        <linearGradient id={ids.brass} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0d08a" />
          <stop offset="0.5" stopColor="#b88d45" />
          <stop offset="1" stopColor="#6e5226" />
        </linearGradient>
        <linearGradient id={ids.beak} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4b525d" />
          <stop offset="0.35" stopColor="#1c2026" />
          <stop offset="1" stopColor="#08090b" />
        </linearGradient>
        <radialGradient id={ids.lens} cx="0.42" cy="0.4" r="0.65">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.35" style={{ stopColor: 'rgb(var(--tr-eye))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--tr-eye))', stopOpacity: 0.35 }} />
        </radialGradient>
        <radialGradient id={ids.heart} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style={{ stopColor: 'rgb(var(--tr-heart))' }} />
          <stop offset="0.6" style={{ stopColor: 'rgb(var(--tr-heart))', stopOpacity: 0.45 }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--tr-heart))', stopOpacity: 0 }} />
        </radialGradient>
        <pattern id={ids.scales} width="8" height="6" patternUnits="userSpaceOnUse">
          <path d="M0,6 Q4,0.8 8,6" fill="none" stroke="rgba(150, 168, 192, 0.22)" strokeWidth="0.7" />
        </pattern>
      </defs>

      {/* The perch: a brass bracket of the Clockspire, with a gear finial and a scroll into the wall. */}
      <g className="tr-perch" aria-hidden="true">
        <path d="M212,181 C214,194 202,202 188,199" stroke={`url(#${ids.brass})`} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <rect x="44" y="175.5" width="172" height="5.5" rx="2.75" fill={`url(#${ids.brass})`} />
        <rect x="44" y="175.5" width="172" height="1.4" rx="0.7" fill="rgba(255, 236, 190, 0.45)" />
        <path d={gear(42, 178.2, 8, 9)} fill={`url(#${ids.brass})`} />
        <circle cx="42" cy="178.2" r="3" fill="#2a2116" />
      </g>

      <g className="tr-turn">
      <g className="tr-bird">
        <g className="tr-tail">
          {TAIL.map((t) => (
            <g key={t.a} transform={`translate(172 146) rotate(${t.a})`}>
              <path d={t.d} fill={`url(#${ids.feather})`} stroke="rgba(150, 165, 185, 0.3)" strokeWidth="0.6" />
              <path d={`M2,0 L${t.l * 0.9},0`} stroke="rgba(150, 165, 185, 0.3)" strokeWidth="0.5" />
            </g>
          ))}
        </g>
        <Wing ids={ids} far />
        <g className="tr-legs">
          <Leg dx={13} ids={ids} far />
          <Leg dx={0} ids={ids} />
        </g>
        <g className="tr-torso">
          <path
            className="tr-body"
            d="M96,78 C84,98 87,134 107,152 C125,165 152,163 178,152 L198,145 C185,127 166,103 146,88 C132,77 118,68 106,67 C101,68 98,72 96,78 Z"
            fill={`url(#${ids.steel})`}
            stroke="rgba(170, 188, 210, 0.28)"
            strokeWidth="0.8"
          />
          <path d="M96,78 C84,98 87,134 107,152 C125,165 152,163 178,152 L198,145 C185,127 166,103 146,88 C132,77 118,68 106,67 C101,68 98,72 96,78 Z" fill={`url(#${ids.scales})`} />
          <path d="M97,96 C100,120 110,142 128,157" stroke={`url(#${ids.brass})`} strokeWidth="0.9" fill="none" opacity="0.55" />
          {/* The clockwork heart: a brass gear turning over the cyan mainspring. */}
          <circle cx="112" cy="122" r="13.5" fill="#07090c" stroke={`url(#${ids.brass})`} strokeWidth="1.6" />
          <circle className="tr-heart" cx="112" cy="122" r="12" fill={`url(#${ids.heart})`} />
          <path d="M112,122 m-6,0 a6,6 0 1,1 6,6 a4,4 0 1,1 -4,-4 a2,2 0 1,1 2,2" fill="none" stroke="rgba(220, 250, 255, 0.55)" strokeWidth="0.6" />
          <g className="tr-gear">
            <path d={CHEST_GEAR} fill={`url(#${ids.brass})`} opacity="0.88" />
            <circle cx="112" cy="122" r="3.4" fill="#2a2116" />
            <circle cx="112" cy="122" r="1.4" fill={`url(#${ids.brass})`} />
          </g>
          <Wing ids={ids} />
          <g className="tr-neck">
            <g className="tr-head">
              <path d="M72,62 L69,71 L75,67 L74,77 L81,71 L83,80 L88,73 L92,79 L95,71 L100,76 L101,69 L106,70 L96,65 L84,63 Z" fill="#15181d" />
              <path
                d="M108,72 C113,58 111,42 99,35 C89,29 75,30 67,39 L65,46 C66,53 69,59 75,63 C82,70 94,76 108,72 Z"
                fill={`url(#${ids.steel})`}
                stroke="rgba(170, 188, 210, 0.3)"
                strokeWidth="0.7"
              />
              <path d="M70,38 C78,32 92,31 102,37" stroke="rgba(170, 186, 206, 0.35)" strokeWidth="0.8" fill="none" />
              <path d="M97,36 C103,44 104,56 100,66" stroke={`url(#${ids.brass})`} strokeWidth="1.8" fill="none" />
              <path d={HEAD_GEAR} fill={`url(#${ids.brass})`} />
              <circle cx="101.5" cy="50" r="1.2" fill="#2a2116" />
              {/* Beak: a heavy, hooked raven bill with a brass seam; the lower half hinges open. */}
              <g className="tr-jaw">
                <path d="M68,55 C56,55.5 44,57.5 33,60.5 C44,62.6 57,62.2 68,60 Z" fill="#0d0f12" stroke="rgba(150, 165, 185, 0.25)" strokeWidth="0.5" />
              </g>
              <path d="M68,39 C56,40 42,45 29,55 C27,57 27.5,59.5 30,59 C42,55.5 55,54.5 68,55 Z" fill={`url(#${ids.beak})`} stroke="rgba(170, 186, 206, 0.35)" strokeWidth="0.6" />
              <path d="M66,41 C55,42 44,46 33,53" stroke={`url(#${ids.brass})`} strokeWidth="0.7" fill="none" opacity="0.8" />
              <path d="M67,43 L60,44.2 M68,46 L61.5,47.4" stroke="rgba(150, 160, 175, 0.55)" strokeWidth="0.5" />
              {/* The lens eye, with a brass ring, a pupil that looks, a brow plate and a lid. */}
              <circle className="tr-eye-glow" cx="83" cy="45" r="8.5" style={{ fill: 'rgb(var(--tr-eye))' }} />
              <circle cx="83" cy="45" r="6.3" fill={`url(#${ids.brass})`} />
              <circle cx="83" cy="45" r="5" fill="#04070a" />
              <circle cx="83" cy="45" r="4.3" fill={`url(#${ids.lens})`} />
              <g className="tr-pupil">
                <circle className="tr-pupil-dot" cx="83" cy="45" r="1.9" fill="#021015" />
                <circle cx="81.7" cy="43.6" r="0.95" fill="#ffffff" opacity="0.9" />
              </g>
              <ellipse className="tr-lid" cx="83" cy="45" rx="6.6" ry="6.6" fill="#1b1f25" />
              <path className="tr-brow" d="M75.5,38.6 C80,36.4 87,36.4 91.5,39 L90.6,40.7 C86,38.9 80,38.9 76.6,40.3 Z" fill={`url(#${ids.brass})`} />
            </g>
          </g>
        </g>
      </g>
      </g>
    </svg>
  );
}
