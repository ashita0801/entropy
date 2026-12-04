import { CharacterStage, createCrossfader } from '@entropy/ui';
import { useEffect, useRef, useState } from 'react';
import nyxaraArt from '../../assets/characters/cutouts/nyxara.webp';
import type { NyxaraExpression } from './entropyTheme';

/** The owner's five studies, registered to the cutout (same head top and book light, knees faded). */
const STUDIES = Object.entries(
  import.meta.glob<string>('../../assets/characters/nyxara-motion/*.webp', { eager: true, query: '?url', import: 'default' }),
)
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([, url]) => url);
const [READ, VISITOR, LEFT, RIGHT, BLINK] = [0, 1, 2, 3, 4];

export interface NyxaraPortraitProps {
  /**
   * The cue's expression. Only one approved illustration exists, so the art does
   * not change; the value is exposed as `data-expression` for later variants.
   */
  readonly expression: NyxaraExpression;
  /** Visual emphasis when the app shows a recorded past state. Supplied by the app; no clock is read. */
  readonly isHistoricalSnapshot?: boolean;
  readonly className?: string;
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Nyxara, the Last Archivist. With motion allowed she is played from the owner's five studies:
 * she reads, looks up to the visitor, glances aside, and blinks, each pose dissolving into the
 * next. In a recorded past snapshot, under reduced motion, or without the studies, she is the
 * owner-selected canonical art #50, still (see assets/characters/ASSETS.md).
 */
export function NyxaraPortrait({ expression, isHistoricalSnapshot = false, className }: NyxaraPortraitProps) {
  const [moving] = useState(() => STUDIES.length === 5 && !reducedMotion());
  const live = moving && !isHistoricalSnapshot;
  const a = useRef<HTMLImageElement>(null);
  const b = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!live || !a.current || !b.current) return undefined;
    const look = createCrossfader(a.current, b.current, STUDIES, 520);
    let on = true;
    const blink = async () => {
      // Blink: a quick close and open, then back to whatever she was doing.
      const layers = [a.current, b.current];
      for (const img of layers) if (img) img.style.transition = 'opacity 90ms linear';
      await look.play([{ frame: BLINK, ms: -380 }, { frame: VISITOR, ms: -380 }]);
      for (const img of layers) if (img) img.style.transition = 'opacity 520ms ease-in-out';
    };
    void (async () => {
      while (on) {
        const done = await look.play([
          { frame: VISITOR, ms: 3200 },
          { frame: READ, ms: 4200 },
          { frame: VISITOR, ms: 1800 },
          { frame: LEFT, ms: 1300 },
          { frame: VISITOR, ms: 2200 },
          { frame: RIGHT, ms: 1200 },
          { frame: VISITOR, ms: 1500 },
        ]);
        if (!done || !on) return;
        await blink();
      }
    })();
    return () => {
      on = false;
      look.cancel();
    };
  }, [live]);

  const alt = `Nyxara, the Last Archivist, in a violet hooded robe with antique-gold embroidery, holding an open, glowing grimoire in the archive${
    isHistoricalSnapshot ? ', shown while reading a recorded past state' : ''
  }.`;
  return (
    <div
      className={['character', 'nyxara', isHistoricalSnapshot ? 'is-historical' : '', live ? 'nyxara-moving' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      data-character="nyxara"
      data-expression={expression}
    >
      <CharacterStage
        aura="rgba(150, 80, 230, 0.42)"
        rim="rgba(255, 220, 170, 0.4)"
        depth={0.35}
        shimmer={live ? undefined : nyxaraArt}
        // Measured on cutouts/nyxara.webp: the open grimoire's light, 75-87% / 41-43%. The studies are
        // registered to the same book position, so the light stays on the book.
        lights={[{ x: 80, y: 42, size: 34, colour: '255, 200, 120', kind: 'breathe', className: 'nyxara-grimoire' }]}
      >
        {live ? (
          <span className="nyxara-frames">
            <img ref={a} className="nyxara-art" src={STUDIES[VISITOR]} width={460} height={640} fetchPriority="high" draggable={false} alt={alt} />
            <img ref={b} className="nyxara-art" src={STUDIES[VISITOR]} width={460} height={640} draggable={false} alt={alt} aria-hidden="true" />
          </span>
        ) : (
          <img className="nyxara-art" src={nyxaraArt} width={460} height={640} fetchPriority="high" draggable={false} alt={alt} />
        )}
      </CharacterStage>
    </div>
  );
}
