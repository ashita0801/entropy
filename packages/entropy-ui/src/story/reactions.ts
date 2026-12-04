/**
 * Part III of the owner's script: short state-driven character lines, spoken while the visitor works in
 * the real application. Every line here is word for word from that script. A reaction plays only when
 * its trigger is REALLY true (an accepted event, or a state the app reports). The cinematic scene
 * dialogue is not here: it belongs to the story player (/story/).
 *
 * Voices: the owner is recording new ones. Each line's file goes to
 *   apps/entropy-host/public/voices/<reaction key>-<n>.mp3   (n = 1, 2 … in the order below)
 * e.g. voices/tick-task-created-1.mp3. Until a file exists, the caption shows on its own.
 * `voice` overrides that path when set; it is null for every line now (no old recordings are used).
 */
import type { StoryVoice } from './sceneScript';

export interface ReactionLine {
  readonly who: StoryVoice;
  readonly text: string;
  readonly voice: string | null;
}

/** Where the new recording of option `n` (0-based) of `key` lives. */
export const voiceFile = (key: string, n: number) => `/voices/${key}-${n + 1}.mp3`;

export type ReactionKey =
  | 'tick-task-created'
  | 'tick-deadline'
  | 'tick-overdue'
  | 'tick-completed'
  | 'tick-quiet'
  | 'tick-invalid'
  | 'nyxara-guidance'
  | 'nyxara-postponed'
  | 'nyxara-completed'
  | 'nyxara-history'
  | 'nyxara-projection'
  | 'morvex-review'
  | 'morvex-small'
  | 'morvex-cancelled'
  | 'morvex-quiet'
  | 'null-ambient'
  | 'null-repeat-postpone'
  | 'null-choice'
  | 'null-after-ending'
  | 'drifter-roaming'
  | 'drifter-evading'
  | 'drifter-captured'
  | 'drifter-released';

/** Each key has one or more alternatives; they take turns so the same words do not repeat. */
export const REACTIONS: Readonly<Record<ReactionKey, readonly ReactionLine[]>> = {
  'tick-task-created': [
    { who: 'tick', text: 'Another intention! Oh, I do love a fresh inscription.', voice: null },
    { who: 'tick', text: 'Let’s see whether this one gets its wings.', voice: null },
  ],
  'tick-deadline': [
    { who: 'tick', text: 'The dial is turning! This one deserves your attention.', voice: null },
    { who: 'tick', text: 'Twenty-four hours! The clock has spoken.', voice: null },
  ],
  'tick-overdue': [
    { who: 'tick', text: 'Ah… the appointed hour has passed.', voice: null },
    { who: 'tick', text: 'I would say I am surprised, but my feathers have learned better.', voice: null },
  ],
  'tick-completed': [
    { who: 'tick', text: 'Done! I heard the gear click!', voice: null },
    { who: 'tick', text: 'One fewer loose thread. Magnificent!', voice: null },
  ],
  'tick-quiet': [{ who: 'tick', text: 'Mmm… steady gears. Peace at last.', voice: null }],
  'tick-invalid': [{ who: 'tick', text: 'Hmm. That mechanism did not engage. Let us try again.', voice: null }],
  'nyxara-guidance': [
    { who: 'nyxara', text: 'Take your time, traveller. A thoughtful decision is worth more than a hurried one.', voice: null },
  ],
  'nyxara-postponed': [
    { who: 'nyxara', text: 'A promise moved forward. Remember, postponement is not completion.', voice: null },
  ],
  'nyxara-completed': [{ who: 'nyxara', text: 'Another intention brought into being. The record is complete.', voice: null }],
  'nyxara-history': [
    { who: 'nyxara', text: 'These are not imagined memories. Each entry records a moment in the Turning.', voice: null },
  ],
  'nyxara-projection': [
    { who: 'nyxara', text: 'The future is a possibility calculated from the present, not a promise written in the stars.', voice: null },
  ],
  'morvex-review': [
    { who: 'morvex', text: 'A familiar contract, returning for another visit. Shall we inspect its terms?', voice: null },
  ],
  'morvex-small': [{ who: 'morvex', text: 'Such a modest sum. Almost invisible, isn’t it?', voice: null }],
  'morvex-cancelled': [{ who: 'morvex', text: 'A severed contract! You have surprised me, traveller.', voice: null }],
  'morvex-quiet': [{ who: 'morvex', text: 'The ledger is quiet. How dreadfully inconvenient for my business.', voice: null }],
  'null-ambient': [
    { who: 'null', text: 'There is always another tomorrow.', voice: null },
    { who: 'null', text: 'What is postponed is not always forgotten.', voice: null },
  ],
  'null-repeat-postpone': [{ who: 'null', text: 'Again? How beautifully familiar.', voice: null }],
  'null-choice': [{ who: 'null', text: 'Choose one… and something else must remain behind.', voice: null }],
  'null-after-ending': [{ who: 'null', text: 'For now…', voice: null }],
  'drifter-roaming': [{ who: 'drifter', text: 'Later… later… later…', voice: null }],
  'drifter-evading': [{ who: 'drifter', text: 'Catch us! Catch us!', voice: null }],
  'drifter-captured': [{ who: 'drifter', text: 'Oh! You found us!', voice: null }],
  'drifter-released': [{ who: 'drifter', text: 'Well then. We shall find another forgotten corner!', voice: null }],
};

/** Reactions to an accepted action may cut in over an ambient remark; ambient ones never interrupt. */
export const AMBIENT: ReadonlySet<ReactionKey> = new Set([
  'tick-quiet',
  'nyxara-guidance',
  'morvex-quiet',
  'null-ambient',
  'drifter-roaming',
  'drifter-evading',
]);
