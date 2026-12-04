import { Fragment, useEffect, type CSSProperties, type ReactNode } from 'react';

/** A small light placed on the art (an eye, a lantern, a mainspring), in percent of the figure box. */
export interface StageLight {
  readonly x: number;
  readonly y: number;
  /** Diameter as a percent of the figure width. */
  readonly size: number;
  /** 'r, g, b' */
  readonly colour: string;
  /** pulse: slow heartbeat; glint: brief bright blink; flicker: uneven, unsettled; breathe: soft swell; blink: steady glow that briefly goes out. */
  readonly kind: 'pulse' | 'glint' | 'flicker' | 'breathe' | 'blink';
  /** Seconds of delay, so lights on one figure do not beat together. */
  readonly delay?: number;
  /** Optional class, so a realm can react to the character's state. */
  readonly className?: string;
  /**
   * For kind 'blink': the colour ('r, g, b') of the lid that briefly closes over the painted eye,
   * so the blink reads even though the eye itself is part of the art. Height is a percent of the figure's height.
   */
  readonly lid?: { readonly colour: string; readonly height: number; readonly width?: number };
}

export interface CharacterStageProps {
  /** The transparent character art (an <img>). */
  readonly children: ReactNode;
  /** The same art's URL: a slow light sweep runs across the figure only, never outside it. */
  readonly shimmer?: string | undefined;
  readonly lights?: readonly StageLight[];
  /** Colour of the soft light behind the figure. */
  readonly aura?: string;
  /** Colour of the thin light that catches the figure's edge. */
  readonly rim?: string;
  /** Parallax strength: 0 is fixed, 1 is the nearest layer. */
  readonly depth?: number;
  /** Idle motion: breathe (slow rise), float (drifts), still (none). */
  readonly motion?: 'breathe' | 'float' | 'still';
  readonly className?: string;
}

/**
 * Reusable 2.5D presentation for a cut-out character: an aura behind, the figure with restrained
 * rim light, and a contact shadow at its feet. Decorative layers are aria-hidden; the image keeps
 * its own alt text. Motion and parallax stop under reduced motion.
 */
export function CharacterStage({ children, shimmer, lights = [], aura, rim, depth = 0.5, motion = 'breathe', className }: CharacterStageProps) {
  useStageParallax();
  const style = {
    ...(aura ? { '--stage-aura': aura } : {}),
    ...(rim ? { '--stage-rim': rim } : {}),
    '--stage-depth': String(depth),
  } as CSSProperties;
  return (
    <div className={['character-stage', `stage-${motion}`, className ?? ''].filter(Boolean).join(' ')} style={style}>
      <span className="stage-aura" aria-hidden="true" />
      <span className="stage-shadow" aria-hidden="true" />
      <div className="stage-figure">
        {/* The pose layer carries one-shot reactions (a nod, a tilt, a lean) so the art, its shimmer
            and its lights move together, separate from the idle motion on the figure. */}
        <div className="stage-pose">
        {children}
        {shimmer && (
          <span
            className="stage-shimmer"
            aria-hidden="true"
            style={{ maskImage: `url(${shimmer})`, WebkitMaskImage: `url(${shimmer})` } as CSSProperties}
          />
        )}
        {lights.map((light, index) => (
          <Fragment key={index}>
          <span
            className={['stage-light', `light-${light.kind}`, light.className ?? ''].filter(Boolean).join(' ')}
            aria-hidden="true"
            style={
              {
                left: `${light.x}%`,
                top: `${light.y}%`,
                width: `${light.size}%`,
                '--light': light.colour,
                animationDelay: `${light.delay ?? 0}s`,
              } as CSSProperties
            }
          />
          {light.kind === 'blink' && light.lid && (
            <span
              className="stage-lid"
              aria-hidden="true"
              style={
                {
                  left: `${light.x}%`,
                  top: `${light.y}%`,
                  width: `${light.lid.width ?? light.size}%`,
                  height: `${light.lid.height}%`,
                  '--lid': light.lid.colour,
                  animationDelay: `${light.delay ?? 0}s`,
                } as CSSProperties
              }
            />
          )}
          </Fragment>
        ))}
        </div>
      </div>
    </div>
  );
}

let listeners = 0;
let detach: (() => void) | undefined;

/**
 * One shared pointer listener for every stage on the page. It writes --stage-px / --stage-py
 * (-1..1) on <html> at most once per frame. Off for coarse pointers and reduced motion.
 */
function useStageParallax(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    listeners += 1;
    if (listeners === 1) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const fine = window.matchMedia('(pointer: fine)');
      const root = document.documentElement;
      let frame = 0;
      let x = 0;
      let y = 0;
      const apply = () => {
        frame = 0;
        // Only the stages get the new values: setting them on <html> made the whole page restyle on every move.
        for (const stage of document.querySelectorAll<HTMLElement>('.character-stage')) {
          stage.style.setProperty('--stage-px', x.toFixed(3));
          stage.style.setProperty('--stage-py', y.toFixed(3));
        }
      };
      const move = (event: PointerEvent) => {
        if (reduce.matches || !fine.matches) return;
        x = (event.clientX / window.innerWidth) * 2 - 1;
        y = (event.clientY / window.innerHeight) * 2 - 1;
        if (!frame) frame = requestAnimationFrame(apply);
      };
      window.addEventListener('pointermove', move, { passive: true });
      detach = () => {
        window.removeEventListener('pointermove', move);
        if (frame) cancelAnimationFrame(frame);
        root.style.removeProperty('--stage-px');
        root.style.removeProperty('--stage-py');
      };
    }
    return () => {
      listeners -= 1;
      if (listeners === 0) {
        detach?.();
        detach = undefined;
      }
    };
  }, []);
}
