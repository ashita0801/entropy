import type { DrifterCue } from '@entropy/world';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import idle from './assets/characters/drifter-motion/01-idle-drift.webp';
import rise from './assets/characters/drifter-motion/02-drift-upward.webp';
import unspool from './assets/characters/drifter-motion/03-stretch-unspool.webp';
import scatter from './assets/characters/drifter-motion/04-scatter-fragments.webp';
import reform from './assets/characters/drifter-motion/05-reform-from-fragments.webp';
import settle from './assets/characters/drifter-motion/06-settle-hover.webp';
import './drifters.css';

/** How many Drifters roam at once; the rest wait in the Archive (the list of cards). */
export const ROAMING_CAP = 6;
/** Creature size in px (also used to centre it on its point). */
const SIZE = 104;

type Mode = 'roam' | 'hover' | 'observe' | 'dash' | 'escape' | 'tease' | 'chase' | 'caught' | 'return';
const LOOK: Record<Mode, string> = { roam: idle, hover: settle, observe: settle, dash: unspool, escape: scatter, tease: rise, chase: unspool, caught: reform, return: rise };

/** Where each roaming creature is right now (screen px), for the Hand of Time. Written by the loop. */
export const CREATURE_AT = new Map<string, { x: number; y: number; open: boolean }>();
/** What a creature passes behind: panels, controls and text. */
const SOLID = '.panel, button:not(.drifter-creature), input, select, textarea, a, label, h1, h2, h3, p, li, .tick-speech';

interface Creature {
  id: string;
  el: HTMLButtonElement | null;
  img: HTMLImageElement | null;
  /** The second picture layer; poses dissolve from one layer to the other. */
  img2: HTMLImageElement | null;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  mode: Mode;
  until: number;
  phase: number;
  face: 1 | -1;
  behind: boolean;
}

interface DrifterRoamersProps {
  /** Eligible Drifters, already ordered by the world cue. Each creature is bound to one task ID. */
  readonly drifters: readonly DrifterCue[];
  readonly caughtId: string | undefined;
  /** Same as clicking the Drifter's card: opens the choice panel, changes nothing. */
  readonly onCatch: (taskId: string) => void;
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The Drifters as creatures: parchment wraiths born from postponed tasks, one per task ID, never
 * duplicated. They roam the whole screen: wander, hover, pause to watch, dash, and scatter from an
 * approaching pointer. Over a panel, a control or text they pass "behind" it: they fade and stop
 * taking clicks, so they never block anything. In the open they can be caught with a click, a tap,
 * or a pinch of the Hand of Time (see `nearestDrifter`); catching makes one wriggle and glow, then
 * opens the same choice panel as its card and changes nothing. Keyboard users use the cards, which
 * stay the accessible path; the creatures are hidden from assistive tech. One animation loop moves
 * them all through refs, with no React re-render per frame. Paused when hidden; still under reduced
 * motion; hidden on small screens.
 */
export function DrifterRoamers({ drifters, caughtId, onCatch }: DrifterRoamersProps) {
  const roaming = drifters.slice(0, ROAMING_CAP);
  const creatures = useRef(new Map<string, Creature>());
  const caught = useRef(caughtId);
  caught.current = caughtId;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const still = reducedMotion();
    let frame = 0;
    let last = performance.now();
    let lastProbe = 0;
    let pointer: { x: number; y: number } | undefined;
    const W = () => window.innerWidth;
    const H = () => window.innerHeight;
    const pick = (c: Creature, fast = false) => {
      // Mostly short hops from where it is, sometimes a long flight across the screen.
      const far = Math.random() < 0.3;
      const reach = far ? Math.max(W(), H()) : 260;
      c.tx = Math.min(W() - SIZE / 2, Math.max(SIZE / 2, (far ? Math.random() * W() : c.x + (Math.random() - 0.5) * reach * 2)));
      c.ty = Math.min(H() - SIZE / 2, Math.max(SIZE / 2, (far ? Math.random() * H() : c.y + (Math.random() - 0.5) * reach)));
      c.speed = fast ? 480 + Math.random() * 220 : 80 + Math.random() * 70;
    };
    const set = (c: Creature, mode: Mode, now: number, ms: number) => {
      c.mode = mode;
      c.until = now + ms;
      if (c.img && c.img2 && c.img.getAttribute('src') !== LOOK[mode]) {
        // Ease between poses: the new pose fades in on the back layer, then the layers swap.
        c.img2.src = LOOK[mode];
        c.img2.style.opacity = '1';
        c.img.style.opacity = '0';
        [c.img, c.img2] = [c.img2, c.img];
      }
      c.el?.setAttribute('data-mode', mode);
    };
    // Is a creature over something solid? One creature per frame, in turn, and without touching
    // styles: elementsFromPoint lists everything under a point, so the creature itself is skipped.
    let probeIndex = 0;
    const solidAt = (x: number, y: number) => {
      for (const hit of document.elementsFromPoint(x, y)) {
        if (hit.closest('.drifter-roam, .tick-wanderer, .ambient-field, .hand-pointer')) continue;
        return Boolean(hit.closest(SOLID));
      }
      return false;
    };
    const probe = () => {
      const all = [...creatures.current.values()];
      if (all.length === 0) return;
      const c = all[probeIndex++ % all.length]!;
      if (!c.el) return;
      const r = SIZE * 0.3;
      const behind = c.mode !== 'caught' && (solidAt(c.x, c.y) || solidAt(c.x - r, c.y) || solidAt(c.x + r, c.y));
      if (behind !== c.behind) {
        c.behind = behind;
        c.el.classList.toggle('creature-behind', behind);
      }
    };
    const clampX = (x: number) => Math.min(W() - SIZE / 2, Math.max(SIZE / 2, x));
    const clampY = (y: number) => Math.min(H() - SIZE / 2, Math.max(SIZE / 2, y));
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.visibilityState === 'visible') {
        if (now - lastProbe > 90) {
          lastProbe = now;
          probe();
        }
        const all = [...creatures.current.values()];
        for (const c of all) {
          if (!c.el) continue;
          if (caught.current === c.id) {
            if (c.mode !== 'caught') {
              // Caught: it goes still and glows where it was caught.
              set(c, 'caught', now, 1e9);
              c.tx = c.x;
              c.ty = c.y;
            }
          } else if (c.mode === 'caught') {
            set(c, 'return', now, 1400);
            pick(c);
          }
          const near = pointer ? Math.hypot(pointer.x - c.x, pointer.y - c.y) : Infinity;
          // Mischief: it sneaks up close to the pointer, hangs there, then bolts the moment you reach for it.
          if (pointer && c.mode === 'tease') {
            c.tx = clampX(pointer.x + Math.cos(c.phase * 2) * 120);
            c.ty = clampY(pointer.y - 70 + Math.sin(c.phase * 3) * 30);
          }
          if (pointer && c.mode !== 'caught' && c.mode !== 'escape' && near < (c.mode === 'tease' ? 70 : 110) && !c.behind) {
            set(c, 'escape', now, 650);
            c.tx = clampX(c.x + ((c.x - pointer.x) / (near || 1)) * 280);
            c.ty = clampY(c.y + ((c.y - pointer.y) / (near || 1)) * 200);
            c.speed = 620;
          }
          if (c.mode === 'chase') {
            // Pesters another Drifter, circling it.
            const other = all.find((o) => o !== c && o.mode !== 'caught');
            if (other) {
              c.tx = clampX(other.x + Math.cos(c.phase * 3) * 70);
              c.ty = clampY(other.y + Math.sin(c.phase * 3) * 45);
            }
          }
          if (now > c.until && c.mode !== 'caught') {
            // Each creature picks its own next move, so no two move in step.
            const roll = Math.random();
            if (c.mode === 'escape' || c.mode === 'dash') set(c, roll < 0.5 ? 'hover' : 'observe', now, 500 + Math.random() * 900);
            else if (roll < 0.36) {
              set(c, 'roam', now, 2200 + Math.random() * 2600);
              pick(c);
            } else if (roll < 0.5) set(c, 'hover', now, 700 + Math.random() * 1200);
            else if (roll < 0.6) set(c, 'observe', now, 900 + Math.random() * 1400);
            else if (roll < 0.76) {
              set(c, 'dash', now, 700);
              pick(c, true);
            } else if (roll < 0.9 && pointer) {
              set(c, 'tease', now, 2500 + Math.random() * 2500);
              c.speed = 210;
            } else if (all.length > 1) {
              set(c, 'chase', now, 2000 + Math.random() * 2000);
              c.speed = 260;
            } else {
              set(c, 'dash', now, 700);
              pick(c, true);
            }
          }
          if (c.mode !== 'hover' && c.mode !== 'observe' && c.mode !== 'caught') {
            const dx = c.tx - c.x;
            const dy = c.ty - c.y;
            const d = Math.hypot(dx, dy);
            if (d > 1) {
              const move = Math.min(d, c.speed * dt);
              // A restless zigzag across the line of travel.
              const wob = Math.sin(c.phase * 9) * (c.mode === 'roam' ? 0.55 : 0.25);
              c.x += (dx / d) * move - (dy / d) * move * wob;
              c.y += (dy / d) * move + (dx / d) * move * wob;
              if (Math.abs(dx) > 4) c.face = dx < 0 ? 1 : -1;
            }
          }
          c.phase += dt;
          const bob = c.mode === 'observe' || c.mode === 'caught' ? 0 : Math.sin(c.phase * (c.mode === 'hover' ? 3 : 1.8)) * 8;
          const tilt = c.mode === 'dash' || c.mode === 'escape' ? -c.face * 14 : Math.sin(c.phase * 2.4) * 5;
          c.el.style.transform = `translate3d(${(c.x - SIZE / 2).toFixed(1)}px, ${(c.y - SIZE / 2 + bob).toFixed(1)}px, 0) scaleX(${c.face}) rotate(${tilt.toFixed(1)}deg)`;
          // Live screen position for the Hand of Time.
          CREATURE_AT.set(c.id, { x: c.x, y: c.y + bob, open: !c.behind });
        }
      }
      frame = requestAnimationFrame(step);
    };    const move = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
    };
    const leave = () => {
      pointer = undefined;
    };
    for (const c of creatures.current.values()) {
      if (CREATURE_AT.has(c.id)) continue;
      c.x = SIZE + Math.random() * (W() - SIZE * 2);
      c.y = SIZE + Math.random() * (H() * 0.6);
      pick(c);
      if (c.el) c.el.style.transform = `translate(${c.x - SIZE / 2}px, ${c.y - SIZE / 2}px)`;
    }
    if (!still) {
      frame = requestAnimationFrame(step);
      window.addEventListener('pointermove', move, { passive: true });
      document.addEventListener('pointerleave', leave);
    } else probe();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
    };
    // Restart the loop when the set of roaming tasks changes; positions survive in the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roaming.map((d) => d.taskId).join('|')]);

  // Forget creatures whose task is no longer an eligible Drifter (reconciled with the world).
  useEffect(() => {
    const live = new Set(roaming.map((d) => d.taskId));
    for (const id of [...creatures.current.keys()]) if (!live.has(id)) creatures.current.delete(id);
    for (const id of [...CREATURE_AT.keys()]) if (!live.has(id)) CREATURE_AT.delete(id);
  });

  if (typeof document === 'undefined' || roaming.length === 0) return null;
  return createPortal(
    <div className="drifter-roam" aria-hidden="true">
      {roaming.map((d, index) => (
        <button
          key={d.taskId}
          ref={(el) => {
            if (!el) return;
            let c = creatures.current.get(d.taskId);
            if (!c) {
              c = { id: d.taskId, el, img: null, img2: null, x: 200, y: 200, tx: 200, ty: 200, speed: 50, mode: 'roam', until: 0, phase: Math.random() * 6, face: 1, behind: false };
              creatures.current.set(d.taskId, c);
            }
            c.el = el;
            const layers = el.querySelectorAll('img');
            if (!c.img || !el.contains(c.img)) {
              c.img = layers[0] ?? null;
              c.img2 = layers[1] ?? null;
            }
          }}
          type="button"
          tabIndex={-1}
          className={`drifter-creature hue-${index % 4}${d.overdue ? ' creature-overdue' : ''}${d.taskId === caughtId ? ' creature-caught' : ''}`}
          data-creature-task={d.taskId}
          title={`Catch the Drifter of ${d.title}`}
          onClick={() => {
            const el = creatures.current.get(d.taskId)?.el;
            el?.classList.add('creature-wriggle');
            setTimeout(() => {
              el?.classList.remove('creature-wriggle');
              onCatch(d.taskId);
            }, 450);
          }}
        >
          <img src={idle} alt="" width={220} height={229} draggable={false} style={{ opacity: 1 }} />
          <img src={idle} alt="" width={220} height={229} draggable={false} style={{ opacity: 0 }} />
        </button>
      ))}
    </div>,
    document.body,
  );
}
