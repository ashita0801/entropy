import { useEffect, useRef } from 'react';

/**
 * Owner: "some dialogues show without their voice". Tick's line beside the Sanctum title and Morvex's
 * line in the Golden Contracts are spoken when they appear or change, once per line per tab, only when
 * the visitor turned sound on, and never over a story plate that is already speaking.
 * A missing file (not recorded yet) just leaves the words.
 */
const SOUND_KEY = 'entropy.story.sound';
const SAID = 'entropy.lines.said';

function said(key: string): boolean {
  try {
    const list: unknown = JSON.parse(sessionStorage.getItem(SAID) ?? '[]');
    const arr = Array.isArray(list) ? (list as string[]) : [];
    if (arr.includes(key)) return true;
    sessionStorage.setItem(SAID, JSON.stringify([...arr, key]));
  } catch {
    /* storage off */
  }
  return false;
}

export function useLineVoice(text: string | undefined, file: string | undefined): void {
  const first = useRef(true);
  useEffect(() => {
    const wasFirst = first.current;
    first.current = false;
    if (!text || !file || typeof Audio === 'undefined' || navigator.webdriver) return undefined;
    if (localStorage.getItem(SOUND_KEY) === 'off') return undefined; // same rule as the sound effects
    if (said(text)) return undefined;
    // after the action's own sound effect, and not over a character plate already speaking
    const t = window.setTimeout(() => {
      if (document.querySelector('.story-plate')) return;
      const a = new Audio(file);
      a.volume = 1;
      void a.play().catch(() => undefined);
    }, wasFirst ? 1200 : 650);
    return () => window.clearTimeout(t);
  }, [text, file]);
}
