/**
 * Public entry of @entropy/world, pure TypeScript narrative state and world
 * reactions.
 *
 * Holds pure, deterministic character cues and approved dialogue. Rendering
 * and animation belong in an app, not here.
 */
export const WORLD_PACKAGE = '@entropy/world';

export {
  NYXARA_THRESHOLD_LINE,
  NYXARA_THRESHOLD_LINE_KEY,
  selectNullCue,
  selectNyxaraCue,
  selectTickCue,
  TICK_DUE_SOON_HORIZON_MS,
  type NullCue,
  type NullCueInput,
  type NullPresence,
  type NullPresenceResolver,
  type NyxaraCue,
  type NyxaraCueInput,
  type NyxaraExpression,
  type NyxaraScene,
  type TickCue,
  type TickCueInput,
  type TickPersistentState,
  type TickTransientReaction,
} from './characters';
export {
  consciousChoiceNullPresence,
  MORVEX_LINES,
  selectMorvexCue,
  selectTickLines,
  TICK_LINES,
  type MorvexCue,
  type MorvexCueInput,
  type TickLines,
} from './dialogue';
export {
  drifterActionCommand,
  selectDrifters,
  type DrifterAction,
  type DrifterCommandInput,
  type DrifterCue,
} from './drifters';
