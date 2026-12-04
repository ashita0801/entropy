import { createCrossfader, type FrameSequencer } from '@entropy/ui';
import { voiceFile } from '@entropy/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import materialize from '../../assets/characters/null-motion/01-materialize.webp';
import hover from '../../assets/characters/null-motion/02-quiet-hover.webp';
import loom from '../../assets/characters/null-motion/03-looming-mantle.webp';
import recede from '../../assets/characters/null-motion/04-recede.webp';
import dissolve from '../../assets/characters/null-motion/05-dissolve.webp';
import absence from '../../assets/characters/null-motion/06-near-absence.webp';
import type { NullPresence } from './entropyTheme';
import './null.css';

export interface NullIntrusionProps {
  /** The Null's presence, from the approved Conscious Choice resolver. */
  readonly presence: NullPresence;
  /** True once the visitor is in the realm (the Threshold is closed). */
  readonly armed: boolean;
  /** True while a task is overdue (Tick's real "concerned" state). Neglect draws the Null in. */
  readonly neglect: boolean;
}

type Reason = 'arrival' | 'stronger' | 'neglect' | 'unbidden';

const FRAMES = [materialize, hover, loom, recede, dissolve, absence];
const [MAT, HOVER, LOOM, RECEDE, DISSOLVE, ABSENT] = [0, 1, 2, 3, 4, 5];
const RANK: Record<NullPresence, number> = { faint: 0, present: 1, defined: 2 };
/** Never two intrusions within this gap, so each stays a shock and never becomes a nuisance. */
const COOLDOWN_MS = 45_000;
/** While the visitor works, the Null also comes unbidden now and then (3 to 6 minutes apart). */
const UNBIDDEN_MIN_MS = 180_000;
const UNBIDDEN_SPREAD_MS = 180_000;

/** The owner's Part III lines for the Null's ambient presence, word for word (no invented lines). */
const CAPTION: Record<Reason, string> = {
  arrival: 'There is always another tomorrow.',
  stronger: 'What is postponed is not always forgotten.',
  neglect: 'What is postponed is not always forgotten.',
  unbidden: 'There is always another tomorrow.',
};

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The villain's entrance. The page drains of colour and shudders, the void floods in, and the
 * Null materialises, swells into its looming mantle, hovers, then recedes and dissolves. It comes
 * on every arrival in the realm, when its presence grows (recorded Conscious Choice events), when a
 * task falls overdue, and unbidden every few minutes while the visitor works. It decides and
 * changes nothing. Click, tap or Escape ends it. Sound only if the visitor turned sounds on.
 * Reduced motion: one still frame for a moment, no shudder or flashes.
 * The figure uses the owner's generated motion studies (images/characters/null/motion), which are
 * already transparent; the canonical silhouette stays in the scene.
 */
export function NullIntrusion({ presence, armed, neglect }: NullIntrusionProps) {
  const [reason, setReason] = useState<Reason>();
  const [leaving, setLeaving] = useState(false);
  const last = useRef(-Infinity);
  const prevPresence = useRef(presence);
  const prevNeglect = useRef(neglect);
  // Owner (video 2026-12-04): on every page load the saved history arrives a moment later, which looked
  // like the Null "growing stronger" and replayed it on each return. Changes in the first seconds are loading.
  const mountedAt = useRef(Date.now());
  const img = useRef<HTMLImageElement>(null);
  const img2 = useRef<HTMLImageElement>(null);
  const player = useRef<FrameSequencer | undefined>(undefined);

  const come = (why: Reason) => {
    const now = Date.now();
    if (now - last.current < COOLDOWN_MS || document.visibilityState !== 'visible') return;
    last.current = now;
    setLeaving(false);
    setReason(why);
    // Owner 2026-12-04: the surge sound is now the recorded dark hit (null_surge.mp3, played by
    // @entropy/ui soundCues when this overlay appears); the old synth surge is no longer played.
    // his Part III ambient line, in the owner's recording, when the visitor has turned sound on
    // never over another character's line (one voice at a time)
    if (localStorage.getItem('entropy.story.sound') !== 'off' && !navigator.webdriver && !document.querySelector('.story-plate')) {
      const voice = new Audio(voiceFile('null-ambient', why === 'stronger' || why === 'neglect' ? 1 : 0));
      window.setTimeout(() => void voice.play().catch(() => undefined), 700); // after the surge, under the caption
    }
  };

  // Every arrival in the realm.
  useEffect(() => {
    if (!armed) return undefined;
    // Owner (video 2026-12-04): the arrival plays once per tab, not again after every film or return.
    const ONCE = 'entropy.null.arrived';
    if (import.meta.env.MODE !== 'test') {
      try { if (sessionStorage.getItem(ONCE)) return undefined; sessionStorage.setItem(ONCE, '1'); } catch { /* storage off: play it */ }
    }
    // After Tick has flown in and landed, so the two never overlap.
    const timer = setTimeout(() => come('arrival'), 5200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed]);

  // Unbidden, while the visitor works.
  useEffect(() => {
    if (!armed) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        come('unbidden');
        next();
      }, UNBIDDEN_MIN_MS + Math.random() * UNBIDDEN_SPREAD_MS);
    };
    next();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed]);

  // The Null grows stronger, or a task falls overdue: rising edges only.
  useEffect(() => {
    const grew = RANK[presence] > RANK[prevPresence.current];
    const fell = neglect && !prevNeglect.current;
    prevPresence.current = presence;
    prevNeglect.current = neglect;
    if (!armed) return;
    if (import.meta.env.MODE !== 'test' && Date.now() - mountedAt.current < 4000) return;
    if (grew) come('stronger');
    else if (fell) come('neglect');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presence, neglect, armed]);

  // The performance: materialise, loom, hover, recede, dissolve.
  useEffect(() => {
    if (!reason || !img.current || !img2.current) return undefined;
    const p = createCrossfader(img.current, img2.current, FRAMES, 380);
    player.current = p;
    let stopped = false;
    const finish = () => {
      if (stopped) return;
      stopped = true;
      p.cancel();
      setLeaving(true);
      setTimeout(() => setReason(undefined), 450);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', key);
    if (reducedMotion()) {
      p.show(HOVER);
      const timer = setTimeout(finish, 2200);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', key);
        };
    }
    const strong = presence === 'defined';
    void p
      .play([
        { frame: MAT, ms: 150 },
        { frame: LOOM, ms: strong ? 1500 : 1100 },
        { frame: HOVER, ms: 900 },
        { frame: LOOM, ms: 600 },
        { frame: RECEDE, ms: 250 },
        { frame: DISSOLVE, ms: 150 },
        { frame: ABSENT, ms: 100 },
      ])
      .then((done) => {
        if (done) finish();
      });
    return () => {
      p.cancel();
      window.removeEventListener('keydown', key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reason]);

  return (
    <>
      <p className="null-announce" role="status" aria-live="polite">
        {reason ? `The Null: ${CAPTION[reason]}` : ''}
      </p>
      {reason &&
        typeof document !== 'undefined' &&
        // Into <body>, so no ancestor with a filter or transform can trap the full-screen layer.
        createPortal(
          <div
            className={`null-intrusion null-why-${reason} null-strength-${presence}${leaving ? ' ni-leaving' : ''}`}
            aria-hidden="true"
            onClick={() => {
              player.current?.cancel();
              setLeaving(true);
              setTimeout(() => setReason(undefined), 450);
            }}
          >
            <span className="ni-void" />
            <span className="ni-veins" />
            <div className="ni-figure">
              <img ref={img} src={absence} alt="" draggable={false} />
              <img ref={img2} src={absence} alt="" draggable={false} />
            </div>
            <p className="ni-caption">
              {[...CAPTION[reason]].map((ch, i) => (
                <span key={i} style={{ animationDelay: `${700 + i * 55}ms` }}>
                  {ch}
                </span>
              ))}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
