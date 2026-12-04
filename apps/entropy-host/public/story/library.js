// State-driven character lines (screenplay Part III). Not part of the linear story; used for reactions.
// Ids: lib_<who>_<nn>. Audio files go in audio/ with the same name, like story lines.
export const LIBRARY = [
  { who: 'tick', when: 'task-created', tags: '[excited][chuckling]', text: 'Another intention! Oh, I do love a fresh inscription.' },
  { who: 'tick', when: 'task-created', tags: '[playful]', text: 'Let’s see whether this one gets its wings.' },
  { who: 'tick', when: 'deadline', tags: '[urgently]', text: 'The dial is turning! This one deserves your attention.' },
  { who: 'tick', when: 'deadline', tags: '[excited]', text: 'Twenty-four hours! The clock has spoken.' },
  { who: 'tick', when: 'overdue', tags: '[tired][sighing]', text: 'Ah… the appointed hour has passed.' },
  { who: 'tick', when: 'overdue', tags: '[dryly]', text: 'I would say I am surprised, but my feathers have learned better.' },
  { who: 'tick', when: 'completed', tags: '[excited][laughing]', text: 'Done! I heard the gear click!' },
  { who: 'tick', when: 'completed', tags: '[pleased]', text: 'One fewer loose thread. Magnificent!' },
  { who: 'tick', when: 'quiet', tags: '[sleepy drowsy voice][humming]', text: 'Mmm… steady gears. Peace at last.' },
  { who: 'tick', when: 'invalid', tags: '[confused]', text: 'Hmm. That mechanism did not engage. Let us try again.' },
  { who: 'nyxara', when: 'guidance', tags: '[softly]', text: 'Take your time, traveller. A thoughtful decision is worth more than a hurried one.' },
  { who: 'nyxara', when: 'postponed', tags: '[thoughtfully]', text: 'A promise moved forward. Remember, postponement is not completion.' },
  { who: 'nyxara', when: 'completed', tags: '[pleased]', text: 'Another intention brought into being. The record is complete.' },
  { who: 'nyxara', when: 'history', tags: '[solemnly]', text: 'These are not imagined memories. Each entry records a moment in the Turning.' },
  { who: 'nyxara', when: 'projection', tags: '[slowly]', text: 'The future is a possibility calculated from the present, not a promise written in the stars.' },
  { who: 'morvex', when: 'review', tags: '[intrigued][whispering]', text: 'A familiar contract, returning for another visit. Shall we inspect its terms?' },
  { who: 'morvex', when: 'small', tags: '[playful][chuckling]', text: 'Such a modest sum. Almost invisible, isn’t it?' },
  { who: 'morvex', when: 'cancelled', tags: '[tired][sighing]', text: 'A severed contract! You have surprised me, traveller.' },
  { who: 'morvex', when: 'quiet', tags: '[bored]', text: 'The ledger is quiet. How dreadfully inconvenient for my business.' },
  { who: 'null', when: 'ambient', tags: '[menacing][whispering]', text: 'There is always another tomorrow.' },
  { who: 'null', when: 'ambient', tags: '[weak][whispering]', text: 'What is postponed is not always forgotten.' },
  { who: 'null', when: 'repeat-postpone', tags: '[playful][menacing]', text: 'Again? How beautifully familiar.' },
  { who: 'drifter', when: 'roaming', tags: '[playful][whispering]', text: 'Later… later… later…' },
  { who: 'drifter', when: 'evading', tags: '[laughing][excited]', text: 'Catch us! Catch us!' },
  { who: 'null', when: 'conscious-choice', tags: '[menacing][slowly]', text: 'Choose one… and something else must remain behind.' },
  { who: 'null', when: 'after-ending', tags: '[weak][whispering][echoing]', text: 'For now…' },
  { who: 'drifter', when: 'captured', tags: '[gasping]', text: 'Oh! You found us!' },
  { who: 'drifter', when: 'released', tags: '[playful][chuckling]', text: 'Well then. We shall find another forgotten corner!' },
];
const n = {};
for (const l of LIBRARY) { n[l.who] = (n[l.who] || 0) + 1; l.id = `lib_${l.who}_${String(n[l.who]).padStart(2, '0')}`; }
