import { AMBIENT_ATTRACT_EVENT, type AmbientAttractor } from '@entropy/ui';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/** What the finger can press: buttons, radio choices and their labels. */
const PRESSABLE = 'button:not([disabled]):not(.drifter-creature), label, input[type="radio"]:not([disabled]), input[type="checkbox"]:not([disabled])';
/** Hold the finger still on a control this long to press it (no pinch needed). */
const DWELL_MS = 900;
/** After a press, wait this long (or move to another control) before the next one. */
const REARM_MS = 1200;

/**
 * The finger as a pointer while a Drifter's choice panel is open. It follows the hand the Hand of
 * Time reports (the same presentation event that moves the dust) and shows a ring where the finger
 * is. Rest the finger on a control and the ring fills; when it is full the control is pressed.
 * A pinch presses at once. A press is an ordinary click, so every rule the panel already has still
 * applies. While a hand is present, the panel's choices grow larger so they are easy to hit. Only
 * active inside `scope`; nothing else on the page reacts.
 */
export function HandPointer({ scope }: { readonly scope: HTMLElement | null }) {
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!scope) return undefined;
    let pinched = false;
    let hovered: Element | null = null;
    let since = 0;
    let pressedAt = -Infinity;
    let pressedOn: Element | null = null;
    const press = (target: Element, now: number) => {
      pressedAt = now;
      pressedOn = target;
      (target as HTMLElement).click();
      ring.current?.classList.add('hand-pressed');
      setTimeout(() => ring.current?.classList.remove('hand-pressed'), 250);
    };
    const onHand = (event: Event) => {
      const hand = (event as CustomEvent<AmbientAttractor | null>).detail;
      const el = ring.current;
      if (!hand || !el) {
        if (el) el.style.opacity = '0';
        scope.classList.remove('hand-active');
        hovered?.classList.remove('hand-hover');
        hovered = null;
        pinched = false;
        return;
      }
      scope.classList.add('hand-active');
      const now = performance.now();
      const under = document.elementFromPoint(hand.x, hand.y);
      const target = under && scope.contains(under) ? under.closest(PRESSABLE) : null;
      if (target !== hovered) {
        hovered?.classList.remove('hand-hover');
        target?.classList.add('hand-hover');
        hovered = target;
        since = now;
      }
      const ready = target !== null && (target !== pressedOn || now - pressedAt > REARM_MS);
      const progress = ready ? Math.min(1, (now - since) / DWELL_MS) : 0;
      el.style.opacity = '1';
      el.style.setProperty('--dwell', progress.toFixed(2));
      el.style.transform = `translate(${hand.x - 22}px, ${hand.y - 22}px) scale(${hand.pose === 'pinch' ? 0.75 : 1})`;
      if (ready && target && ((hand.pose === 'pinch' && !pinched) || progress >= 1)) {
        press(target, now);
        since = now;
      }
      pinched = hand.pose === 'pinch';
    };
    window.addEventListener(AMBIENT_ATTRACT_EVENT, onHand);
    return () => {
      window.removeEventListener(AMBIENT_ATTRACT_EVENT, onHand);
      hovered?.classList.remove('hand-hover');
      scope.classList.remove('hand-active');
    };
  }, [scope]);
  if (!scope || typeof document === 'undefined') return null;
  return createPortal(<span ref={ring} className="hand-pointer" aria-hidden="true" />, document.body);
}
