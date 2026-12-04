/** ENTROPY character palette (art bible). Presentation only. */
export const ENTROPY_PALETTE = {
  voidObsidian: '#07090D',
  turningCyan: '#00F0FF',
  aevarynAmber: '#F59E0B',
  nyxaraViolet: '#A855F7',
  decayMoss: '#4D7C0F',
  fractureCrimson: '#DC2626',
  antiqueGold: '#C5A059',
  tarnishedSilver: '#8A9EA7',
  velvetDeep: '#160D24',
} as const;

export type EntropyColour = (typeof ENTROPY_PALETTE)[keyof typeof ENTROPY_PALETTE];

// The cue unions are defined once, in @entropy/world.
export type { NullPresence, NyxaraExpression, TickPersistentState, TickTransientReaction } from '@entropy/world';

/** Makes a React `useId` value safe for SVG `id` and `url(#...)` references. */
export function svgIdPrefix(reactId: string): string {
  return `e${reactId.replace(/[^A-Za-z0-9_-]/g, '')}`;
}
