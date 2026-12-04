import { CREATURE_AT } from './DrifterRoamers';

/**
 * Hand of Time helpers. The light around the hand is now the realm's own dust (AmbientField in
 * @entropy/ui, moved by setAmbientAttractor); this file only finds the Drifter card under the hand.
 */

/** The Drifter card nearest a viewport point, by its task ID (read from `data-task-id`). */
export function nearestDrifter(point: { x: number; y: number }, now = performance.now()): string | undefined {
  // First, a roaming Drifter creature right under the hand: pinch on it to catch it. Creatures move,
  // so their live positions (written by DrifterRoamers each frame) are read every call; there are at most six.
  let near: { id: string; d: number; el: HTMLElement } | undefined;
  for (const [id, at] of CREATURE_AT) {
    if (!at.open) continue;
    const d = Math.hypot(at.x - point.x, at.y - point.y);
    const el = document.querySelector<HTMLElement>(`.drifter-creature[data-creature-task="${CSS.escape(id)}"]`);
    if (el && d < 120 && (!near || d < near.d)) near = { id, d, el };
  }
  for (const el of document.querySelectorAll<HTMLElement>('.drifter-creature.creature-pointed')) {
    if (el !== near?.el) el.classList.remove('creature-pointed');
  }
  if (near) {
    near.el.classList.add('creature-pointed');
    return near.id;
  }
  // Card centres are re-measured at most every 250 ms, so the hand loop does not force a layout
  // read on every frame.
  if (!centreCache || now - centreCache.at > 250) {
    const centres: { id: string; x: number; y: number }[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('button.drifter[data-task-id]')) {
      const box = element.getBoundingClientRect();
      if (box.width === 0) continue;
      centres.push({ id: element.dataset.taskId!, x: box.left + box.width / 2, y: box.top + box.height / 2 });
    }
    centreCache = { at: now, centres };
  }
  let best: { id: string; d: number } | undefined;
  for (const c of centreCache.centres) {
    const d = Math.hypot(c.x - point.x, c.y - point.y);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  // Only a Drifter actually under the hand: pinching anywhere else catches nothing (and leaves the
  // finger free to press the choice panel's buttons).
  return best && best.d < 110 ? best.id : undefined;
}

let centreCache: { at: number; centres: { id: string; x: number; y: number }[] } | undefined;
