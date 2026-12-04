import { useEffect, useRef } from 'react';

export interface AmbientFieldProps {
  /** Dust colours (RGB triples as 'r, g, b'). */
  readonly dust: readonly string[];
  /** Spark colour ('r, g, b'). */
  readonly spark: string;
  /** Overall drift: 'rise' (embers, motes) or 'fall' (dust). */
  readonly drift?: 'rise' | 'fall';
}

/** A point the dust gathers around, in viewport pixels: a loose swirl when open, a tight knot when pinched. */
export interface AmbientAttractor {
  readonly x: number;
  readonly y: number;
  readonly pose: 'open' | 'pinch';
}

/** Presentation-only window event that moves the dust; never part of the world's event contracts. */
export const AMBIENT_ATTRACT_EVENT = 'entropy:attract';

/** Draw the realm's dust towards a point (for example the visitor's hand), or release it with undefined. */
export function setAmbientAttractor(attractor: AmbientAttractor | undefined): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AmbientAttractor | null>(AMBIENT_ATTRACT_EVENT, { detail: attractor ?? null }));
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number; // depth 0.3 (far) .. 1 (near)
  r: number;
  phase: number;
  /** Radius this mote keeps around an open hand. */
  ring: number;
  spark: boolean;
  colour: string;
  /** 0..1: how strongly it is gathered right now (eases in and out). */
  held: number;
}

/**
 * The shared atmosphere for both realms: drifting dust, small sparks and the occasional glimmer,
 * in three depth bands. Fixed behind all content (z-index -1, pointer-events none). Lower density
 * on small screens; paused while the tab is hidden; one still frame under reduced motion.
 * While an attractor is set (the Hand of Time), the nearer dust gathers and swirls around it and
 * the field is lifted above the page, still never interactive.
 */
export function AmbientField({ dust, spark, drift = 'rise' }: AmbientFieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext?.('2d');
    if (!element || !ctx || typeof window.matchMedia !== 'function') return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let motes: Mote[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let target: AmbientAttractor | undefined;
    let focus: { x: number; y: number } | undefined;
    let pinch = 0; // eased 0..1
    let wasPinched = false;

    const seed = () => {
      // Soft points of light gain nothing from a sharper backing store; 1x keeps the fill cost low.
      const dpr = 1;
      width = window.innerWidth;
      height = window.innerHeight;
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(width < 640 ? 26 : 70, (width * height) / 18000));
      motes = Array.from({ length: count }, (_, i) => {
        const z = 0.3 + Math.random() * 0.7;
        const isSpark = i % 7 === 0;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0,
          vy: 0,
          z,
          r: (isSpark ? 1.4 : 0.9) * z + 0.3,
          phase: Math.random() * Math.PI * 2,
          ring: 28 + Math.random() * 70,
          spark: isSpark,
          colour: isSpark ? spark : dust[i % dust.length]!,
          held: 0,
        };
      });
    };

    const halos = new Map<string, HTMLCanvasElement>();
    const halo = (colour: string) => {
      let sprite = halos.get(colour);
      if (!sprite) {
        sprite = document.createElement('canvas');
        sprite.width = sprite.height = 32;
        const g = sprite.getContext('2d');
        if (g) {
          const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
          grad.addColorStop(0, `rgba(${colour}, 1)`);
          grad.addColorStop(1, `rgba(${colour}, 0)`);
          g.fillStyle = grad;
          g.fillRect(0, 0, 32, 32);
        }
        halos.set(colour, sprite);
      }
      return sprite;
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      if (focus) {
        // A faint warmth where the hand is; no ring, no cursor.
        const radius = 90 - pinch * 50;
        const glow = ctx.createRadialGradient(focus.x, focus.y, 0, focus.x, focus.y, radius);
        glow.addColorStop(0, `rgba(${spark}, ${(0.16 + pinch * 0.22).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${spark}, 0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(focus.x - radius, focus.y - radius, radius * 2, radius * 2);
      }
      for (const m of motes) {
        // Sparks glimmer briefly now and then; dust holds a soft steady light. Gathered motes brighten.
        const twinkle = m.spark ? Math.max(0, Math.sin(t / 900 + m.phase)) ** 6 : 0.55 + 0.25 * Math.sin(t / 2400 + m.phase);
        const base = (m.spark ? 0.15 + 0.85 * twinkle : twinkle) * (0.35 + 0.5 * m.z);
        const alpha = Math.min(1, base + m.held * (0.55 + pinch * 0.3));
        const r = m.r * (1 + m.held * (0.8 + pinch * 0.4));
        ctx.beginPath();
        ctx.fillStyle = `rgba(${m.colour}, ${alpha.toFixed(3)})`;
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.fill();
        if ((m.spark && twinkle > 0.6) || m.held > 0.5) {
          // A soft falloff, not a flat disc, so a glowing mote never reads as a bubble. Drawn from a
          // cached sprite per colour: building a gradient per mote per frame was the costly part.
          ctx.globalAlpha = Math.min(1, alpha * (0.3 + m.held * 0.2));
          ctx.drawImage(halo(m.colour), m.x - r * 4.5, m.y - r * 4.5, r * 9, r * 9);
          ctx.globalAlpha = 1;
        }
      }
    };

    const step = (t: number) => {
      const dt = Math.min(64, last ? t - last : 16);
      last = t;
      const k = dt / 16; // 1 at 60 fps
      const dir = drift === 'rise' ? -1 : 1;
      if (target) {
        // Ease towards the reported hand: the model answers about 20 times a second, the field
        // moves at the display rate, so the swirl glides instead of stepping.
        focus = focus ? { x: focus.x + (target.x - focus.x) * Math.min(1, 0.5 * k), y: focus.y + (target.y - focus.y) * Math.min(1, 0.5 * k) } : { x: target.x, y: target.y };
      }
      pinch += ((target?.pose === 'pinch' ? 1 : 0) - pinch) * Math.min(1, 0.15 * k);
      const pinched = target?.pose === 'pinch';
      if (wasPinched && !pinched && focus) {
        // Releasing a pinch lets the gathered light go with a soft bloom.
        for (const m of motes) {
          if (m.held < 0.3) continue;
          const dx = m.x - focus.x;
          const dy = m.y - focus.y;
          const d = Math.hypot(dx, dy) || 1;
          m.vx += (dx / d) * 3.2 * m.held;
          m.vy += (dy / d) * 3.2 * m.held;
        }
      }
      wasPinched = pinched;
      for (const m of motes) {
        // Only the nearer dust (about three quarters) answers the hand; the far layer keeps drifting.
        const answers = target !== undefined && focus !== undefined && m.z > 0.42;
        m.held += ((answers ? 1 : 0) - m.held) * Math.min(1, (answers ? 0.05 : 0.02) * k);
        if (answers && focus) {
          const radius = m.ring * (1 - pinch * 0.82);
          const angle = m.phase + t * (0.0007 + pinch * 0.0016) * (m.z + 0.3);
          const tx = focus.x + Math.cos(angle) * radius;
          const ty = focus.y + Math.sin(angle) * radius * 0.8;
          const pull = (0.022 + pinch * 0.03) * m.held;
          m.vx += (tx - m.x) * pull * k;
          m.vy += (ty - m.y) * pull * k;
        }
        const damping = Math.pow(answers ? 0.86 : 0.95, k);
        m.vx *= damping;
        m.vy *= damping;
        // Nearer motes move faster: depth reads as parallax. The drift fades while a mote is held.
        const free = 1 - m.held;
        m.x += m.vx * k + Math.sin(t / 4000 + m.phase) * dt * 0.004 * m.z * free;
        m.y += m.vy * k + dir * dt * 0.006 * m.z * free;
        if (m.y < -8) m.y = height + 8;
        if (m.y > height + 8) m.y = -8;
        if (m.x < -8) m.x = width + 8;
        if (m.x > width + 8) m.x = -8;
      }
      if (!target && focus && motes.every((m) => m.held < 0.02)) focus = undefined;
      element.classList.toggle('ambient-gathering', target !== undefined || focus !== undefined);
      draw(t);
      frame = requestAnimationFrame(step);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (reduce.matches) {
        draw(0);
        return;
      }
      if (document.visibilityState === 'visible') frame = requestAnimationFrame(step);
    };
    const resize = () => {
      seed();
      start();
    };
    const attract = (event: Event) => {
      const detail = (event as CustomEvent<AmbientAttractor | null>).detail;
      // Reduced motion: the dust stays still and nothing gathers.
      const valid = detail && Number.isFinite(detail.x) && Number.isFinite(detail.y) && !reduce.matches;
      target = valid ? detail : undefined;
    };

    seed();
    start();
    window.addEventListener('resize', resize);
    window.addEventListener(AMBIENT_ATTRACT_EVENT, attract);
    document.addEventListener('visibilitychange', start);
    reduce.addEventListener?.('change', start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener(AMBIENT_ATTRACT_EVENT, attract);
      document.removeEventListener('visibilitychange', start);
      reduce.removeEventListener?.('change', start);
      element.classList.remove('ambient-gathering');
    };
    // Keyed by value, so a new array with the same colours does not restart the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dust.join('|'), spark, drift]);

  return <canvas ref={canvas} className="ambient-field" aria-hidden="true" />;
}
