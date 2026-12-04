/**
 * Public entry of @entropy/ui: React UI shared by both realms (world lifecycle controls, the
 * Observatory of Turning and the Engine Lens). Not a pure package; each app styles it with
 * `@entropy/ui/ui.css` plus its own theme.
 */
export const UI_PACKAGE = '@entropy/ui';

export { EngineLens, type ProjectedMark } from './EngineLens';
export { Observatory, OBSERVATORY_FUTURE_DAYS, OBSERVATORY_PAST_DAYS, OBSERVATORY_RANGE_MS } from './Observatory';
export { DAY_MS, HOUR_MS, timeMode, useWorld, whenSettled, type TimeMode } from './world';
export { WorldControls } from './WorldControls';
export { PolicyReplayPanel } from './PolicyReplayPanel';
export { PLAIN_MESSAGES, plainReason } from './plainReason';
export { DecayLayer, describeDecay } from './DecayLayer';
export { GhostPanel } from './GhostPanel';
export { LightlessHour } from './LightlessHour';
export { DECOYS, HINT_TIMES_MS, HOLD_EXIT_MS, hintStage, createHoldDetector, lightlessReveals, type Reveal } from './lightless';
export { createBlowDetector as createLightlessBlowDetector, describeMicError, LIGHTLESS_BLOW_SETTINGS, openBlowMicrophone, type BlowMicrophone } from './micBlow';
export { CharacterStage, type CharacterStageProps, type StageLight } from './CharacterStage';
export { Place, usePlaces, type PlaceSpec, type Places } from './places';
export { WorldNav, type RealmId } from './WorldNav';
export { STORY_ACTS, storyHref, travelThroughStory, playActOnce, markActSeen, type StoryAct } from './storyActs';
export { StoryDirector, storyEvent, storyState, storyStates, type StoryMoment } from './story/StoryDirector';
export { REACTIONS, voiceFile, type ReactionKey } from './story/reactions';
export { useLineVoice } from './story/lineVoice';
export { createCrossfader, createFrameSequencer, steps, type FrameSequencer, type FrameStep } from './FrameSequence';
export {
  AMBIENT_ATTRACT_EVENT,
  AmbientField,
  setAmbientAttractor,
  type AmbientAttractor,
  type AmbientFieldProps,
} from './AmbientField';
export { useNoticeFade, NOTICE_MS } from './noticeFade';
export { installSoundCues, playCue } from './soundCues';
