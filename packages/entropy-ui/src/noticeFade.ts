import { useEffect, useState } from 'react';

/** How long a result note stays before it fades: errors a little longer, so they can be read. */
export const NOTICE_MS = { ok: 6000, info: 6000, error: 12000 } as const;
const FADE_MS = 900;

/**
 * A result note ("Pay rent" postponed by a day) shows, waits a few seconds, fades, then is gone.
 * A new note starts the clock again. Returns 'shown', 'leaving' (fading) or 'gone'.
 * Presentation only: the caller keeps its own message state.
 */
export function useNoticeFade(notice: { readonly kind: string } | undefined): 'shown' | 'leaving' | 'gone' {
  const [phase, setPhase] = useState<'shown' | 'leaving' | 'gone'>('shown');
  useEffect(() => {
    setPhase('shown');
    if (!notice) return undefined;
    const life = NOTICE_MS[notice.kind as keyof typeof NOTICE_MS] ?? NOTICE_MS.info;
    const fade = window.setTimeout(() => setPhase('leaving'), life);
    const gone = window.setTimeout(() => setPhase('gone'), life + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [notice]);
  return phase;
}
