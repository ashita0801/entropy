import { CharacterStage, createCrossfader } from '@entropy/ui';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import nullArt from '../../assets/characters/cutouts/null.webp';
import hover from '../../assets/characters/null-motion/02-quiet-hover.webp';
import loom from '../../assets/characters/null-motion/03-looming-mantle.webp';
import recede from '../../assets/characters/null-motion/04-recede.webp';
import type { NullPresence } from './entropyTheme';

export interface TheNullSilhouetteProps {
  /** Chosen by the caller from a world cue. The component never chooses its own presence. */
  readonly presence: NullPresence;
  readonly className?: string;
}

/** Presence maps to how solid the void looks; it never changes the art itself. */
const PRESENCE: Record<NullPresence, number> = { faint: 0.45, present: 0.65, defined: 0.92 };
const FRAMES = [hover, loom, recede];

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The Null in the scene. With motion allowed it drifts slowly between the owner's hover, loom and
 * recede studies (images/characters/null/motion), each dissolving into the next. With reduced
 * motion it shows the approved ink study (#66), still. Presence comes from recorded events only.
 */
export function TheNullSilhouette({ presence, className }: TheNullSilhouetteProps) {
  const label = `The Null, a ${presence} void silhouette.`;
  const [moving] = useState(() => !reducedMotion());
  const a = useRef<HTMLImageElement>(null);
  const b = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!moving || !a.current || !b.current) return undefined;
    const p = createCrossfader(a.current, b.current, FRAMES, 1800);
    let live = true;
    void (async () => {
      while (live) {
        const done = await p.play([
          { frame: 0, ms: 4000 },
          { frame: 1, ms: 2500 },
          { frame: 0, ms: 3000 },
          { frame: 2, ms: 1800 },
        ]);
        if (!done) return;
      }
    })();
    return () => {
      live = false;
      p.cancel();
    };
  }, [moving]);

  return (
    <div
      className={['character', 'the-null', `null-${presence}`, moving ? 'null-moving' : '', className ?? ''].filter(Boolean).join(' ')}
      data-character="the-null"
      data-presence={presence}
      role="img"
      aria-label={label}
      style={{ '--null-opacity': String(PRESENCE[presence]) } as CSSProperties}
    >
      {moving ? (
        <CharacterStage aura="rgba(70, 50, 110, 0.3)" rim="rgba(150, 160, 175, 0.2)" depth={0.2} motion="float">
          <div className="null-frames">
            <img ref={a} className="null-art" src={hover} width={520} height={785} alt={label} draggable={false} decoding="async" />
            <img ref={b} className="null-art" src={hover} width={520} height={785} alt={label} draggable={false} decoding="async" />
          </div>
        </CharacterStage>
      ) : (
        <CharacterStage
          aura="rgba(70, 50, 110, 0.35)"
          rim="rgba(150, 160, 175, 0.25)"
          depth={0.2}
          motion="float"
          // Measured on cutouts/null.webp: eyes at 22% / 34% and 37% / 33%. No shimmer: the void takes no light.
          lights={[
            { x: 22.1, y: 33.9, size: 10, colour: '220, 225, 235', kind: 'flicker' },
            { x: 37.4, y: 32.8, size: 12, colour: '220, 225, 235', kind: 'flicker', delay: 0.4 },
          ]}
        >
          <img className="null-art" src={nullArt} width={213} height={320} alt={label} draggable={false} decoding="async" />
        </CharacterStage>
      )}
    </div>
  );
}
