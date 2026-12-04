import type { Decay, DecaySignal } from '@entropy/core';
import { useEffect, useState } from 'react';
import cDust from './assets/decay/clockspire-dust.webp';
import cWebs from './assets/decay/clockspire-webs.webp';
import cCracks from './assets/decay/clockspire-cracks.webp';
import gDust from './assets/decay/gilded-abyss-dust.webp';
import gWebs from './assets/decay/gilded-abyss-webs.webp';
import gCracks from './assets/decay/gilded-abyss-cracks.webp';
import './decay.css';

export type DecayRealm = 'clockspire' | 'gilded-abyss';

interface DecayLayerProps {
  /** From `decayOf` for the viewed time (recorded, or the projection's state in the future). */
  readonly decay: Decay;
  /** True when the viewed time is in the future: the decay is projected, not recorded. */
  readonly projected: boolean;
  /** Whose artwork the atmosphere is tuned for. Same levels and rules in both realms. */
  readonly realm?: DecayRealm;
}

const LABEL: Record<DecaySignal['kind'], [string, string]> = {
  'overdue-task': ['overdue task', 'overdue tasks'],
  'postponed-task': ['postponed task', 'postponed tasks'],
  'overdue-bill': ['overdue bill', 'overdue bills'],
  'leaking-subscription': ['leaking contract', 'leaking contracts'],
  'over-budget': ['over the monthly budget', 'over the monthly budget'],
};

const NAME = ['Pristine', 'Dust settles', 'Fading', 'Crumbling', 'Ruin'] as const;
const ROMAN = ['0', 'I', 'II', 'III', 'IV'] as const;
/** Atmospheric lines only. The real causes are always named beside them (describeDecay). */
const MOOD = [
  'The realm stands undisturbed.',
  'One neglected matter disturbs the Turning.',
  'The mechanisms are beginning to falter.',
  'Neglect has begun to mark this realm.',
  'The realm bears the weight of forgotten obligations.',
] as const;

const ART: Record<DecayRealm, { dust: string; webs: string; cracks: string }> = {
  clockspire: { dust: cDust, webs: cWebs, cracks: cCracks },
  'gilded-abyss': { dust: gDust, webs: gWebs, cracks: gCracks },
};

export function describeDecay(decay: Decay): string {
  if (decay.level === 0) return 'Decay 0 of 4: nothing is neglected.';
  const parts = decay.signals.map((s) =>
    s.kind === 'over-budget' ? LABEL[s.kind][0] : `${s.count} ${LABEL[s.kind][s.count === 1 ? 0 : 1]}`,
  );
  return `Decay ${decay.level} of 4 (${NAME[decay.level]}): ${parts.join(', ')}.`;
}

/**
 * The Decay: as neglect piles up at the viewed time, the realm's atmosphere ages. The page itself
 * never changes: light weakens and the edges darken behind the content, dust drifts behind it, and
 * cobwebs (level 3) and cracks (level 4) gather at the screen's corners. Purely derived from `decay`;
 * it records nothing. Everything fades in and out, so fixing a problem lets the realm recover gradually.
 * Mount it as a direct child of the app's <main> (no filtered ancestor), so its fixed layers cover the viewport.
 */
export function DecayLayer({ decay, projected, realm = 'clockspire' }: DecayLayerProps) {
  const [shown, setShown] = useState(true);
  const level = decay.level;
  const art = ART[realm];
  const toggle = () => setShown((s) => !s);
  // The realm's own artwork loses light and colour: decay.css filters the world backdrop (never the page)
  // while <html data-decay> is set. Cleared at levels 0-1, when hidden, and when this unmounts.
  useEffect(() => {
    const el = document.documentElement;
    if (shown && level >= 2) { el.dataset.decay = String(level); el.dataset.decayRealm = realm; }
    else { delete el.dataset.decay; delete el.dataset.decayRealm; }
    return () => { delete el.dataset.decay; delete el.dataset.decayRealm; };
  }, [shown, level, realm]);
  return (
    <>
      <section
        className={`realm-condition decay-caption realm-${realm} level-${level}${projected ? ' projected' : ''}`}
        role="status"
        aria-label="The condition of the realm"
        data-testid="decay-caption"
        data-level={level}
      >
        {/* A small brass gauge: the needle stands at the level decayOf gave; nothing is smoothed or guessed. */}
        <svg className="rc-gauge" viewBox="-60 -60 120 72" aria-hidden="true" focusable="false">
          <path className="rc-arc" d="M-48 0 A48 48 0 0 1 48 0" />
          <path className="rc-arc-worn" d="M-48 0 A48 48 0 0 1 48 0" style={{ strokeDasharray: `${(level / 4) * 151} 151` }} />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={`rotate(${-90 + i * 45})`}>
              <line y1="-52" y2="-42" className={`rc-notch${i === level ? ' is-here' : ''}`} />
              <text y="-30" className="rc-numeral" transform={`rotate(${90 - i * 45} 0 -30)`}>{ROMAN[i]}</text>
            </g>
          ))}
          <g className="rc-needle" style={{ rotate: `${-90 + level * 45}deg` }}>
            <path d="M-2.4 0 L0 -40 L2.4 0 Z" />
          </g>
          <circle r="5" className="rc-hub" />
        </svg>
        <div className="rc-text">
          <p className="rc-kicker">The condition of the realm</p>
          <div className="rc-row">
            <strong className="rc-level">Level {ROMAN[level]}</strong>
            <span className="rc-name">{NAME[level]}</span>
            {projected && <span className="badge hypothetical rc-projected">projected, not recorded</span>}
          </div>
          <p className="rc-mood">{MOOD[level]}</p>
          <p className="rc-causes">{describeDecay(decay)}</p>
        </div>
        <button type="button" className="decay-toggle" aria-pressed={shown} onClick={toggle}>
          Environmental decay: {shown ? 'On' : 'Off'}
        </button>
      </section>
      {/* Behind the content: weaker light, darker edges, dust. Always mounted so changes fade both ways. */}
      {shown && (
        <div className={`decay-atmos realm-${realm} level-${level}`} aria-hidden="true">
          {/* No page-wide wash (owner): the shadow gathers only towards the edges, in the realm's own colour. */}
          <span className="decay-shade" />
          <span className="decay-vignette" />
          <img className="decay-dust" src={art.dust} alt="" draggable={false} />
        </div>
      )}
      {/* Level 1 is the caption alone; the corner layer starts at level 2 (owner review, 2026-12-03). */}
      {shown && level >= 2 && (
        <div className={`decay-layer realm-${realm} level-${level}`} data-level={level} aria-hidden="true">
          <img className="decay-webs" src={art.webs} alt="" draggable={false} />
          <img className="decay-cracks" src={art.cracks} alt="" draggable={false} />
          {/* From level 3, a few specks of dust and grit drift down from the upper corners (slow, never flashing). */}
          {level >= 3 && (
            <span className="decay-grit">
              {Array.from({ length: level === 4 ? 10 : 6 }, (_, i) => (
                <i key={i} style={{ left: `${i % 2 ? 92 - i * 2.2 : 3 + i * 2.4}%`, animationDelay: `${-i * 2.3}s`, animationDuration: `${14 + (i % 4) * 3}s` }} />
              ))}
            </span>
          )}
        </div>
      )}
    </>
  );
}
