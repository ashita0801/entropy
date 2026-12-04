import { CharacterStage, createCrossfader } from '@entropy/ui';
import { useLineVoice } from '@entropy/ui';
import { useEffect, useRef, useState } from 'react';
import morvexArt from './assets/characters/morvex-cutout.webp';

/** The owner's eight turn studies, registered to the cutout (same eye line and head size, knees faded). */
const TURN = Object.entries(
  import.meta.glob<string>('./assets/characters/morvex-motion/*.webp', { eager: true, query: '?url', import: 'default' }),
)
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([, url]) => url);
/** While he watches, he turns to survey the vault about every half minute. */
const SURVEY_MS = 30_000;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Morvex, the Collector and Broker: owner-selected canonical art #15 as an approved transparent
 * cutout (see assets/ASSETS.md). Presentation only. He never decides or cancels anything. His line
 * (owner-approved, Tier 4) comes from `selectMorvexCue` and reflects only real D-02 signals and
 * accepted cancellations. When he starts watching, or speaks a new line, he turns: left profile,
 * through front, to right profile and back, from the owner's turn studies; then the cutout returns.
 */
/** Voices for his lines (entropy-world MORVEX_LINES). "Dissolved" reuses his recorded cancellation line. */
const MORVEX_LINE_VOICE: Readonly<Record<string, string>> = {
  'This contract has been with you a while, and it is small. Worth a look?': '/voices/morvex-line-leak.mp3',
  'Small, yes. But not old enough to call a leak.': '/voices/morvex-line-cost-only.mp3',
  'Time has passed. But this contract is not small.': '/voices/morvex-line-age-only.mp3',
  'A contract dissolved, by your hand. I only keep the ledger.': '/voices/morvex-line-dissolved.mp3',
};

export function Morvex({ watching, line }: { readonly watching: boolean; readonly line?: string | undefined }) {
  // Owner: his words are spoken when they appear (words only until the file is recorded).
  useLineVoice(line, line ? MORVEX_LINE_VOICE[line] : undefined);
  const [turning, setTurning] = useState(false);
  const a = useRef<HTMLImageElement>(null);
  const b = useRef<HTMLImageElement>(null);
  const busy = useRef(false);
  const canTurn = TURN.length === 8 && !reducedMotion();

  const turn = async () => {
    if (!canTurn || busy.current || !a.current || !b.current) return;
    busy.current = true;
    const p = createCrossfader(a.current, b.current, TURN, 150);
    setTurning(true);
    // Profile and front poses hold long enough to read; the in-betweens pass quickly.
    await p.play([
      { frame: 0, ms: 500 },
      { frame: 1, ms: 120 },
      { frame: 2, ms: 120 },
      { frame: 3, ms: 1300 },
      { frame: 4, ms: 120 },
      { frame: 5, ms: 700 },
      { frame: 6, ms: 120 },
      { frame: 7, ms: 400 },
    ]);
    setTurning(false);
    busy.current = false;
  };

  const wasWatching = useRef(watching);
  useEffect(() => {
    const rising = watching && !wasWatching.current;
    wasWatching.current = watching;
    if (rising) void turn();
    if (!canTurn) return undefined;
    // He surveys the vault now and then: about every half minute while watching, less often at rest.
    let timer: ReturnType<typeof setTimeout>;
    let first = true;
    const next = () => {
      const gap = first ? 6000 : watching ? SURVEY_MS * (0.7 + Math.random() * 0.6) : SURVEY_MS * (1.2 + Math.random());
      first = false;
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible') void turn();
        next();
      }, gap);
    };
    next();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);

  const lastLine = useRef(line);
  useEffect(() => {
    const changed = lastLine.current !== line;
    lastLine.current = line;
    if (changed && line) void turn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line]);

  return (
    <figure
      className={`character morvex${watching ? ' morvex-watching' : ''}${turning ? ' morvex-turning' : ''}`}
      data-character="morvex"
      data-state={watching ? 'watching' : 'idle'}
    >
      <CharacterStage
        aura={watching ? 'rgba(245, 158, 11, 0.42)' : 'rgba(200, 120, 40, 0.3)'}
        rim="rgba(255, 214, 140, 0.45)"
        depth={0.45}
        // He leans in when a leak is spotted, and holds it while he watches.
        className={watching ? 'morvex-stage stage-react-lean' : 'morvex-stage'}
        shimmer={turning ? undefined : morvexArt}
        // Measured on morvex-cutout.webp: left eye 59.9% / 13.2%, right eye 66% / 14.6%. He blinks in every
        // state (a lid in his skin tone closes over the painted eye); watching, the glow burns larger.
        lights={
          turning
            ? []
            : [
                { x: 59.9, y: 13.2, size: 8, colour: '110, 190, 255', kind: 'blink', delay: 2, className: watching ? 'morvex-eye-watching' : '', lid: { colour: '44, 50, 66', height: 2.4, width: 5.5 } },
                { x: 66, y: 14.6, size: 7, colour: '110, 190, 255', kind: 'blink', delay: 2, className: watching ? 'morvex-eye-watching' : '', lid: { colour: '44, 50, 66', height: 2.2, width: 5 } },
              ]
        }
      >
        <img
          className="morvex-base"
          src={morvexArt}
          width={471}
          height={600}
          decoding="async"
          draggable={false}
          alt="Morvex, the Collector, a horned broker in an obsidian tailcoat with antique-gold trim."
        />
        {canTurn && (
          <span className="morvex-turn" aria-hidden="true">
            <img ref={a} src={TURN[0]} alt="" width={471} height={600} draggable={false} />
            <img ref={b} src={TURN[0]} alt="" width={471} height={600} draggable={false} />
          </span>
        )}
      </CharacterStage>
      {line && (
        <figcaption className="morvex-line" data-testid="morvex-line">
          {line}
        </figcaption>
      )}
    </figure>
  );
}
