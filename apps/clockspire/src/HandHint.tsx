import { AMBIENT_ATTRACT_EVENT, type AmbientAttractor } from '@entropy/ui';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { nearestDrifter } from './particles';

/**
 * A short line beside the hand while the Hand of Time is on, so the gesture never has to be
 * remembered: over a Drifter it says "Pinch to catch", while pinching one it says "Got it. Open
 * your hand to see the choices". Follows the same presentation event the dust uses; decorative,
 * and hidden when the choice panel is already open (the panel has its own hint).
 */
export function HandHint({ panelOpen }: { readonly panelOpen: boolean }) {
  const tip = useRef<HTMLSpanElement>(null);
  const open = useRef(panelOpen);
  open.current = panelOpen;
  useEffect(() => {
    let holding = false;
    const onHand = (event: Event) => {
      const hand = (event as CustomEvent<AmbientAttractor | null>).detail;
      const el = tip.current;
      if (!el) return;
      if (!hand) {
        el.style.opacity = '0';
        holding = false;
        return;
      }
      const over = nearestDrifter(hand, performance.now()) !== undefined;
      if (hand.pose === 'pinch' && (over || holding)) holding = true;
      if (hand.pose === 'open' && holding) holding = false;
      const text = holding ? 'Got it. Open your hand to see the choices.' : over && !open.current ? 'Pinch to catch it.' : '';
      if (el.textContent !== text) el.textContent = text;
      el.style.opacity = text ? '1' : '0';
      el.style.transform = `translate(${hand.x + 30}px, ${hand.y - 46}px)`;
    };
    window.addEventListener(AMBIENT_ATTRACT_EVENT, onHand);
    return () => window.removeEventListener(AMBIENT_ATTRACT_EVENT, onHand);
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(<span ref={tip} className="hand-hint" aria-hidden="true" />, document.body);
}
