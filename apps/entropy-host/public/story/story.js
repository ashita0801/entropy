// ENTROPY — The Myth of the Last Hour. Story data for the presentation.
// Beat types:
//   { dir: '...' }                         visual direction caption
//   { who, tags, text, sfx? }              a spoken line (audio id is generated)
//   { cue: 'name' }                        trigger a visual effect
//   { sfx: 'name' }                        play a sound effect only
//   { title: '...', sub?: '...' }          cinematic title card

export const CAST = {
  nyxara:  { name: 'Nyxara',   title: 'The Last Archivist',       img: 'assets/characters/nyxara.webp',        color: '#d7b8ff' },
  // Aevaryn art stays out until its source is confirmed. A gold sigil stands in.
  aevaryn: { name: 'Aevaryn',  title: 'Keeper of the Turning',    img: null,                                    color: '#f3cf7a' },
  tick:    { name: 'Tick',     title: 'Clockwork Raven',          img: 'assets/characters/tick.webp',          color: '#9fe3ff' },
  morvex:  { name: 'Morvex',   title: 'Collector of Leaks',       img: 'assets/characters/morvex-cutout.webp', color: '#ffb35c' },
  null:    { name: 'The Null', title: 'Lord of the Unspent Hours', img: 'assets/characters/null.webp',         color: '#b0a6c9' },
  drifter: { name: 'Drifters', title: 'Born of “later”',          img: 'assets/characters/drifter.webp',       color: '#a6ffcf' },
};

// Backgrounds come from images/character-bible/references (WebP copies in assets/bg).
// realm picks the particle family and light colour.
export const BG = {
  archive:      { src: 'assets/env/clockspire-archive.jpg', realm: 'archive' },
  spire:        { src: 'assets/bg/spire.webp',        realm: 'spire' },
  ledger:       { src: 'assets/bg/ledger.webp',       realm: 'archive' },
  dial:         { src: 'assets/bg/dial.webp',         realm: 'spire' },
  library:      { src: 'assets/bg/library.webp',      realm: 'spire' },
  candle:       { src: 'assets/bg/candle.webp',       realm: 'candle' },
  observatory:  { src: 'assets/bg/observatory.webp',  realm: 'observatory' },
  vaultgate:    { src: 'assets/bg/vaultgate.webp',    realm: 'abyss' },
  treasury:     { src: 'assets/bg/treasury.webp',     realm: 'abyss' },
  vault:        { src: 'assets/bg/vault.webp',        realm: 'abyss' },
  market:       { src: 'assets/bg/market.webp',       realm: 'abyss' },
  treasureroom: { src: 'assets/bg/treasureroom.webp', realm: 'abyss' },
  orrery:       { src: 'assets/bg/orrery.webp',       realm: 'observatory' },
  cosmic:       { src: 'assets/bg/cosmic.webp',       realm: 'null' },
  // kept for the Two Realms portals
  clockspire:   { src: 'assets/bg/spire.webp',        realm: 'spire' },
  abyss:        { src: 'assets/bg/treasury.webp',     realm: 'abyss' },
};

export const SCENES = [
  // ───────────────────────── PROLOGUE
  {
    id: 's01', act: 'Prologue · Before the First Second', title: 'The Silence Before Time',
    bg: null, mood: 'void', fx: ['stars', 'clock'], cast: [],
    beats: [
      // Like a film in a theatre: darkness and real silence, one heartbeat, one tick, then wind and the slow clock.
      // (owner: the black opening must never look frozen) a quiet line shows while the darkness holds
      { dir: 'The world is awakening…' },
      { sfx: 'heartbeat' }, { pause: 1500 },
      { sfx: 'tick1' }, { pause: 1200 },
      { sfx: 'wind' }, { pause: 800 },
      { cue: 'gather' },
      { who: 'nyxara', tags: '[whispering][slowly]', text: 'Before the first sunrise… before the first calendar was written… before humanity ever learned to measure a moment… there was the Turning.' },
      { who: 'nyxara', tags: '[pause]', text: 'Creation. Growth. Decay. Dissolution. Rebirth.' },
      { cue: 'clock-show' },
      { who: 'nyxara', tags: '[softly]', text: 'Everything moved. Everything changed. And everything had a cost.' },
      { who: 'nyxara', tags: '[solemnly][slowly]', text: 'Every second carried a possibility. Every action left a consequence. Nothing was infinite. Not even time.' },
      { who: 'nyxara', tags: '[long pause]', text: 'And then… humanity discovered a world without an apparent ending.' },
      { cue: 'notifications' },
      { dir: 'Notifications, endless scrolling and fading calendars flicker between the rings.' },
      { who: 'nyxara', tags: '[weak][sadly]', text: 'Attention was divided. Intentions were postponed. Resources were consumed. And the things once promised to the future… began disappearing from the present.' },
      { cue: 'null-rise' },
      { who: 'null', tags: '[menacing][whispering][echoing]', text: 'Tomorrow…' },
      { who: 'null', tags: '[pause]', text: 'Tomorrow will do.' },
      { who: 'null', tags: '[weak][whispering]', text: 'Tomorrow always does.' },
      { cue: 'fracture' }, { sfx: 'drum' },
      { title: 'ENTROPY', sub: 'The Myth of the Last Hour' },
    ],
  },
  // ───────────────────────── ACT I
  {
    id: 's02', act: 'Act I · The Threshold', title: 'The Last Archivist',
    bg: 'archive', mood: 'archive', fx: ['dust', 'books', 'candles'], cast: [{ who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'The frame enters an immense celestial archive.' },
      { sfx: 'bell' },
      { who: 'nyxara', tags: '[warmly][softly]', text: 'Ah… another traveller.' },
      { who: 'nyxara', tags: '[chuckles]', text: 'Welcome to the edge of the Turning. I am Nyxara. The Last Archivist.' },
      { who: 'nyxara', tags: '[pause]', text: 'I keep the records of things remembered… and things abandoned.' },
      { who: 'nyxara', tags: '[thoughtfully]', text: 'Do not be alarmed by the silence. This place has been waiting a very long time.' },
      { cue: 'book-open' },
      { who: 'nyxara', tags: '[slowly]', text: 'Before you enter, there is something you should understand. You are not entering a kingdom of clocks and golden vaults. You are entering a reflection of the choices that shape an ordinary life.' },
      { who: 'nyxara', tags: '[pause]', text: 'Every intention begins somewhere. Some become action. Some become obligations. Some are postponed until they are almost forgotten.' },
      { cue: 'aev-vision' },
      { who: 'aevaryn', tags: '[solemnly][echoing]', text: 'Let the traveller enter.', distant: true },
      { who: 'nyxara', tags: '[playful][softly]', text: 'Well… the Keeper has never been particularly fond of waiting.' },
      { who: 'nyxara', tags: '[chuckles]', text: 'Come. He is expecting you.' },
      { cue: 'doors' },
    ],
  },
  // ───────────────────────── ACT II
  {
    id: 's03', act: 'Act II · The Clockspire', title: 'The Keeper of the Turning',
    bg: 'spire', mood: 'spire', fx: ['dust', 'gears', 'clock'], cast: [{ who: 'aevaryn', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'The frame ascends the clock tower. The gears slow as you approach.' },
      { cue: 'aev-closeup' },
      { cue: 'clock-show' },
      { who: 'aevaryn', tags: '[deep][slowly][solemnly]', text: 'You have arrived.' },
      { who: 'aevaryn', tags: '[pause]', text: 'Look around you. Every moving gear represents a moment. Every turning ring represents the passage of time. Every mark upon this mechanism represents a choice.' },
      { who: 'aevaryn', tags: '[pause]', text: 'I am Aevaryn. Keeper of the Turning. I do not create time. I maintain its balance.' },
      { who: 'nyxara', tags: '[thoughtfully]', text: 'My lord, the mechanisms have grown restless. The records of abandoned intentions are overflowing.' },
      { who: 'aevaryn', tags: '[weak][solemnly]', text: 'I know. Humanity has learned to measure its hours… yet forgotten to direct them.' },
      { who: 'aevaryn', tags: '[long pause]', text: 'Then let the traveller begin by giving intention a form.' },
    ],
  },
  {
    id: 's04', act: 'Act II · The Clockspire', title: 'The Ledger of Hours',
    bg: 'ledger', mood: 'spire', fx: ['dust', 'ledger', 'candles'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'tick', pos: 'right' }],
    beats: [
      { dir: 'An enchanted writing desk. The ledger opens. A metallic pen begins to write.' },
      { sfx: 'typing' }, { cue: 'ledger-write' },
      { who: 'nyxara', tags: '[warmly][explaining]', text: 'Here, traveller, is the Ledger of Hours. A place for the promises you make to yourself.' },
      { who: 'nyxara', tags: '[pause]', text: 'An idea that needs attention. A responsibility that cannot be forgotten. A plan you intend to bring into existence.' },
      { who: 'nyxara', text: 'Give your intention a name. Assign its importance. And, when a moment has been appointed, give it a due date.' },
      { who: 'tick', tags: '[excited][playful]', text: 'Click!' },
      { who: 'tick', tags: '[chuckling]', text: 'Inscribed in brass and bound to the spire. A fine intention, wanderer… now let us see if it survives the week.' },
      { who: 'nyxara', tags: '[amused]', text: 'Recording an intention is the beginning. Acting upon it is what gives it meaning.' },
      { who: 'tick', tags: '[bored][dryly]', text: 'Yes, yes. I shall refrain from congratulating anyone too early.' },
      { cue: 'ledger-seal' },
      { who: 'tick', tags: '[pleased][excited]', text: 'Recorded! Another promise entrusted to the spire. I shall keep an eye on this one.', state: 'On task created' },
    ],
  },
  {
    id: 's05', act: 'Act II · The Clockspire', title: 'The Measure of Importance',
    bg: 'spire', mood: 'spire', fx: ['dust', 'priority', 'candles'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'aevaryn', pos: 'right' }, { who: 'tick', pos: 'perch' }],
    beats: [
      { dir: 'Three sections of the ledger glow. One task rises in gold.' },
      { cue: 'priority-low' },
      { who: 'nyxara', tags: '[thoughtfully][slowly]', text: 'Not every intention asks for the same measure of attention. Some things may wait.' },
      { cue: 'priority-mid' },
      { who: 'nyxara', text: 'Some deserve a place at the centre of your day. And some… cannot be postponed without consequence.' },
      { cue: 'priority-high' },
      { who: 'aevaryn', tags: '[solemnly]', text: 'Importance is not measured by the noise a task makes. It is measured by the consequence of neglecting it.' },
      { who: 'tick', tags: '[playful][scoffing]', text: 'Which explains why I have stopped listening to the Drifters. They consider absolutely everything an emergency.' },
      { who: 'nyxara', tags: '[chuckling]', text: 'Your priorities help you distinguish what deserves attention now from what may reasonably wait.' },
      { who: 'nyxara', tags: '[softly]', text: 'But remember… a priority is a decision. It is not a guarantee that the decision will be honoured.' },
    ],
  },
  {
    id: 's06', act: 'Act II · The Clockspire', title: 'The Dial of Tomorrow',
    bg: 'dial', mood: 'alarm', fx: ['dust', 'dial'], cast: [{ who: 'tick', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'A celestial dial lights up. Its markers creep toward the present.' },
      { cue: 'dial-amber' },
      { who: 'tick', tags: '[gasping][urgently]', text: 'Wait! Wait!' },
      { who: 'tick', tags: '[excited]', text: 'Twenty-four hours remain on the dial! The shadow of the deadline is already touching the ledger!' },
      { who: 'tick', tags: '[pause]', text: 'Tomorrow arrives whether the work is ready or not!' },
      { who: 'nyxara', tags: '[explaining][softly]', text: 'Tick watches the commitments approaching their appointed moment. When something approaches within twenty-four hours, he warns you. When its appointed time passes, he notices.' },
      { who: 'tick', tags: '[angry][playful]', text: 'I do considerably more than notice! I calculate, observe, remember…' },
      { who: 'tick', tags: '[scoffing]', text: '…and occasionally save this entire spire from disaster!' },
      { who: 'nyxara', tags: '[amused]', text: 'An overdue task is not a judgement. It is a signal. Something once intended remains unresolved.' },
      { cue: 'dial-red' }, { sfx: 'bell' },
      { who: 'tick', tags: '[tired][concerned]', text: 'That one slipped past… and the ink is still wet.', state: 'On overdue' },
      { who: 'tick', tags: '[pause]', text: 'Look at the Drifters gathering near the rafters.' },
      { who: 'tick', tags: '[thoughtfully]', text: 'Shall we examine it before another hour disappears?' },
    ],
  },
  {
    id: 's07', act: 'Act II · The Clockspire', title: 'The Drifters in the Rafters',
    bg: 'library', mood: 'mischief', fx: ['dust', 'drifters'], cast: [{ who: 'tick', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'Small creatures peek from behind gears and dart between shadows. Click one to catch it.' },
      { cue: 'drifters-in' },
      { pause: 4500 },
      { cue: 'refrain' },
      { pause: 2500 },
      { who: 'drifter', tags: '[playful][whispering]', text: 'Later… later… later!' },
      { who: 'tick', tags: '[angry][scoffing]', text: 'Oh, not you lot again!' },
      { who: 'nyxara', tags: '[thoughtfully]', text: 'These are the Drifters. Born from unfinished intentions and repeatedly postponed plans.' },
      { who: 'nyxara', tags: '[pause]', text: 'They gather wherever a commitment has been pushed beyond its appointed moment.' },
      { who: 'drifter', tags: '[playful][laughing]', text: 'Not today! Perhaps tomorrow!' },
      { who: 'tick', tags: '[tired]', text: 'See what I endure?' },
      { who: 'nyxara', text: 'Each Drifter represents an actual postponed task. Catch one, and examine the promise it carries.' },
      { cue: 'drifter-catch' },
      { who: 'tick', tags: '[excited][chuckling]', text: 'Well caught! Now, let us see what this little nuisance has been carrying.' },
      { cue: 'drifter-choices' },
      { who: 'nyxara', tags: '[slowly][explaining]', text: 'You have three choices. Restore the task to its previous due date. Reschedule it to a new date of your choosing. Or release the commitment if it no longer deserves a place in your ledger.' },
      { who: 'nyxara', tags: '[pause]', text: 'Catching is only the beginning. The decision is yours.' },
      { cue: 'drifter-release' },
      { who: 'tick', tags: '[pleased][chuckling]', text: 'Recorded! One fewer loose thread in the spire. The mainspring hums a little lighter.', state: 'After accepted action' },
    ],
  },
  {
    id: 's08', act: 'Act II · The Clockspire', title: 'The Candle of the Last Hour',
    bg: 'candle', mood: 'candle', fx: ['candle'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'tick', pos: 'right' }],
    beats: [
      { dir: 'A single candle on the Archivist’s desk. The flame breathes.' },
      { pause: 3500 },
      { who: 'nyxara', tags: '[whispering][softly]', text: 'Not every delay needs to become a battle. Sometimes a promise requires a little more room.' },
      { who: 'nyxara', tags: '[pause]', text: 'But there is a difference between choosing to postpone… and allowing time to disappear without awareness.' },
      { who: 'tick', tags: '[curious][softly]', text: 'One breath, traveller. One deliberate postponement.' },
      { who: 'nyxara', text: 'The candle marks that decision. When extinguished through an accepted action, it moves the associated commitment forward by one day.' },
      { dir: 'Blow… or click the flame.' },
      { cue: 'candle-out' },
      { who: 'tick', tags: '[excited][gasping]', text: 'Oh! There it goes!' },
      { who: 'nyxara', tags: '[pleased][softly]', text: 'Recorded. The commitment has moved forward by one day.' },
      { who: 'nyxara', tags: '[pause]', text: 'Remember, traveller… a postponement is still a decision. It is not completion.' },
      { who: 'tick', tags: '[confused][playful]', text: 'Hmm… the air is still. Try again, traveller. Or use the extinguishing control.', state: 'If no breath is heard', variant: 'no-breath' },
    ],
  },
  // ───────────────────────── ACT III
  {
    id: 's09', act: 'Act III · The Observatory of Turning', title: 'The One History',
    bg: 'observatory', mood: 'cosmic', fx: ['stars', 'astrolabe'], cast: [{ who: 'aevaryn', pos: 'right' }, { who: 'nyxara', pos: 'left' }, { who: 'tick', pos: 'perch' }],
    beats: [
      { dir: 'The spire dissolves into a celestial chamber. A golden astrolabe turns.' },
      { sfx: 'heartbeat' },
      { who: 'aevaryn', tags: '[solemnly][deeply]', text: 'You have witnessed the movement of an intention. Now witness the memory of the Turning.' },
      { who: 'aevaryn', tags: '[pause]', text: 'This is the Observatory.' },
      { cue: 'history' },
      { who: 'nyxara', tags: '[explaining][slowly]', text: 'Here, every accepted action leaves a record. A task created. A deadline changed. A commitment postponed. A task completed. A resource recorded. A contract released.' },
      { who: 'nyxara', tags: '[pause]', text: 'These moments form one shared history. Not two separate memories. One.' },
      { cue: 'astro-back' },
      { who: 'aevaryn', text: 'Move backwards, and the mechanism reconstructs the state of an earlier moment.' },
      { cue: 'astro-now' },
      { who: 'aevaryn', tags: '[pause]', text: 'Return to the present, and witness what exists now.' },
      { cue: 'astro-future' },
      { who: 'aevaryn', tags: '[long pause]', text: 'Turn towards the future… and you do not see a prophecy.' },
      { who: 'aevaryn', tags: '[menacing][slowly]', text: 'You see a possibility.' },
      { who: 'nyxara', text: 'The future projection is calculated from recorded history, the current state and the applicable rules.' },
      { who: 'tick', tags: '[excited]', text: 'Which means we can examine what might happen before it happens!' },
      { who: 'tick', tags: '[playful]', text: 'Assuming somebody hasn’t hidden my controls again.' },
    ],
  },
  // ───────────────────────── ACT IV
  {
    id: 's10', act: 'Act IV · The Gilded Abyss', title: 'Descent into the Vault',
    bg: 'vaultgate', mood: 'gold', fx: ['embers', 'chain', 'coins'], cast: [{ who: 'morvex', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'A golden chain descends into darkness. Coins run like rivers.' },
      { cue: 'descend' }, { sfx: 'bell' },
      { who: 'morvex', tags: '[smoothly][playful]', text: 'Well, well… a visitor from the upper spire.' },
      { who: 'morvex', tags: '[chuckles]', text: 'Welcome to my little kingdom beneath the Turning.' },
      { who: 'morvex', tags: '[pause]', text: 'While Clockspire counts your fleeting hours… I keep a far more patient ledger.' },
      { who: 'nyxara', tags: '[softly]', text: 'Here, we examine another form of entropy. The quiet consumption of resources.' },
      { who: 'morvex', tags: '[intrigued]', text: 'Every coin you promise leaves a golden thread behind. Every recurring contract returns for another conversation. And every forgotten payment…' },
      { who: 'morvex', tags: '[sighing]', text: 'Ah. Those are my particular favourites.' },
    ],
  },
  {
    id: 's11', act: 'Act IV · The Gilded Abyss', title: 'The Ledger of Resources',
    bg: 'treasury', mood: 'gold', fx: ['embers', 'treasury', 'candles'], cast: [{ who: 'morvex', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'An ornate ledger opens. Golden figures rise from the page.' },
      { cue: 'treasury-open' },
      { who: 'morvex', tags: '[smoothly][explaining]', text: 'Let us examine what enters your treasury… and what quietly departs.' },
      { who: 'morvex', tags: '[pause]', text: 'Record the resources received. Record the expenses incurred. Give each entry its amount, date and details.' },
      { who: 'nyxara', text: 'Time and money may appear to belong to separate worlds. Yet both are governed by the same principle. What is recorded can be examined. What is ignored may remain unnoticed.' },
      { who: 'morvex', tags: '[playful]', text: 'Indeed. A ledger is much more patient than memory.' },
      { cue: 'treasury-entry' }, { sfx: 'coin' },
      { who: 'morvex', tags: '[pleased]', text: 'Ah! There it is. Another entry in the ledger. The first step towards understanding is knowing where things go.', state: 'After an accepted entry' },
    ],
  },
  {
    id: 's12', act: 'Act IV · The Gilded Abyss', title: 'The Art of Restraint',
    bg: 'vault', mood: 'gold', fx: ['embers', 'budget', 'candles'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'morvex', pos: 'right' }],
    beats: [
      { dir: 'A golden boundary forms around the treasury.' },
      { cue: 'budget-ring' },
      { who: 'nyxara', tags: '[thoughtfully]', text: 'A treasury is not protected merely by counting what enters it. One must also understand what has already been promised.' },
      { who: 'morvex', tags: '[measured]', text: 'A budget gives a resource a boundary. It allows you to compare what was intended with what has actually been spent.' },
      { cue: 'budget-fill' },
      { who: 'morvex', tags: '[chuckling]', text: 'Without a boundary, every purchase appears harmless in isolation. Until the ledger is opened.' },
      { who: 'nyxara', text: 'Awareness is not the same as restriction. The purpose is not to prevent every expense. It is to make the consequences visible.' },
    ],
  },
  {
    id: 's13', act: 'Act IV · The Gilded Abyss', title: 'Morvex’s Golden Contracts',
    bg: 'market', mood: 'gold', fx: ['embers', 'contracts'], cast: [{ who: 'morvex', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'Golden contracts hang from fine chains. One begins to glow.' },
      { cue: 'contract-glow' },
      { pause: 3000 },
      { who: 'morvex', tags: '[intrigued][whispering]', text: 'Ah… now this is interesting.' },
      { who: 'morvex', tags: '[pause]', text: 'Look closely at this contract. A modest little toll, renewing itself quietly in the dark, month after month.' },
      { who: 'morvex', tags: '[chuckles]', text: 'It is not particularly large. That is precisely what makes it so easy to overlook.' },
      { who: 'nyxara', text: 'Recurring commitments deserve a different kind of attention. Their cost repeats. And repetition can make an expense invisible.' },
      { who: 'morvex', tags: '[playful][smoothly]', text: 'Tell me, traveller… are you still buying what this contract promises? Or are you merely paying to forget it exists?' },
      { cue: 'contract-lift' },
      { who: 'morvex', tags: '[intrigued][softly]', text: 'This contract has been with you a while… and it is small. Worth a look?', state: 'D-02: old + small' },
      { who: 'morvex', tags: '[playful]', text: 'Small, yes. But not old enough to call a leak.', state: 'D-02: only small' },
      { who: 'morvex', tags: '[measured]', text: 'Time has passed. But this contract is not small.', state: 'D-02: only old' },
      { who: 'nyxara', text: 'The system identifies a pattern worth examining. It does not decide whether a subscription should remain. That decision belongs to you.' },
      { who: 'morvex', tags: '[chuckling]', text: 'I merely keep the ledger. I never cancel a contract without its owner’s hand.' },
    ],
  },
  {
    id: 's14', act: 'Act IV · The Gilded Abyss', title: 'The Dissolving Contract',
    bg: 'treasureroom', mood: 'gold', fx: ['embers', 'contracts', 'candles'], cast: [{ who: 'morvex', pos: 'right' }, { who: 'nyxara', pos: 'left' }],
    beats: [
      { dir: 'The visitor selects a contract. Its golden seal breaks.' },
      { cue: 'contract-lift' },
      { cue: 'contract-dissolve' }, { sfx: 'shatter' },
      { who: 'morvex', tags: '[tired][sighing]', text: 'Ah… so this is how our arrangement ends.' },
      { who: 'morvex', tags: '[pause]', text: 'All those quiet renewals. All those little visits to your treasury.' },
      { who: 'nyxara', tags: '[softly]', text: 'A conscious decision. Not an accusation against the expense… simply a choice made with awareness.' },
      { who: 'morvex', tags: '[smoothly][slightly amused]', text: 'Seal broken. Contract dissolved. That recurring commitment will no longer continue beyond its recorded cancellation point.' },
      { who: 'morvex', tags: '[pause]', text: 'Well then… I suppose the ledger has one less obligation to remember.' },
    ],
  },
  // ───────────────────────── ACT V
  {
    id: 's15', act: 'Act V · The Revelation', title: 'The Two Realms',
    bg: 'orrery', mood: 'cosmic', fx: ['stars', 'realms'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'aevaryn', pos: 'center' }, { who: 'morvex', pos: 'right' }, { who: 'tick', pos: 'perch' }],
    beats: [
      { dir: 'Clockspire and the Gilded Abyss appear together. A golden thread joins them.' },
      { cue: 'thread' },
      { who: 'nyxara', tags: '[thoughtfully][slowly]', text: 'Do you see it now? In one realm, we examine the hours we have promised. In another, the resources we have committed.' },
      { who: 'nyxara', tags: '[pause]', text: 'Two different worlds. One underlying history.' },
      { who: 'aevaryn', tags: '[solemnly]', text: 'Every accepted action enters the Turning. Every decision changes the state of what follows.' },
      { who: 'morvex', tags: '[playful]', text: 'One may keep a thousand contracts… or release those that no longer serve a purpose.' },
      { who: 'tick', tags: '[excited][chuckling]', text: 'And one may create a hundred tasks! Although I would personally recommend finishing a few first.' },
      { who: 'nyxara', tags: '[laughing]', text: '…' },
      { who: 'tick', tags: '[bored]', text: 'What? I am merely observing.' },
    ],
  },
  {
    id: 's16', act: 'Act V · The Revelation', title: 'The Null Speaks',
    bg: 'cosmic', mood: 'null', fx: ['stars', 'astrolabe', 'whispers'], cast: [{ who: 'null', pos: 'center' }, { who: 'nyxara', pos: 'left' }, { who: 'aevaryn', pos: 'right' }],
    beats: [
      { dir: 'The astrolabe flickers. A shadow crosses its rings. The air goes still.' },
      { sfx: 'heartbeat' }, { cue: 'null-rise' },
      { who: 'null', tags: '[menacing][whispering][slowly]', text: 'How noble… how organised… how very determined.' },
      { who: 'null', tags: '[pause]', text: 'You have written your tasks. You have counted your coins. You have inspected your contracts.' },
      { who: 'null', tags: '[voice breaking][weak]', text: 'But what of the things you will never begin?' },
      { who: 'null', tags: '[long pause]', text: 'The promises you will postpone again? The hours you will surrender because tomorrow seems so generous?' },
      { who: 'nyxara', tags: '[angry][softly]', text: 'The Null. Lord of the Unspent Hours.' },
      { who: 'null', tags: '[menacing][whispering]', text: 'I need not defeat you. I need only whisper…' },
      { who: 'null', tags: '[pause]', text: 'Later.' },
      { who: 'null', tags: '[long pause]', text: 'Tomorrow.' },
      { who: 'aevaryn', tags: '[deeply][solemnly]', text: 'You mistake delay for destiny. You mistake uncertainty for surrender.' },
    ],
  },
  // ───────────────────────── ACT VI
  {
    id: 's17', act: 'Act VI · The Conscious Choice', title: 'What Shall Remain?',
    bg: 'spire', mood: 'choice', fx: ['dust', 'choice', 'candles'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'aevaryn', pos: 'right' }, { who: 'tick', pos: 'perch' }, { who: 'null', pos: 'far' }],
    beats: [
      { dir: 'Back in the Clockspire. Two commitments glow in the ledger.' },
      { cue: 'choice-show' },
      { who: 'nyxara', tags: '[gentle][softly]', text: 'Traveller… the Turning does not ask you to carry everything. Nor does it demand that every promise remain unchanged.' },
      { who: 'nyxara', tags: '[pause]', text: 'It asks only that you choose consciously.' },
      { who: 'aevaryn', tags: '[solemnly][slowly]', text: 'Every life contains commitments worth protecting. And others that must eventually be released.' },
      { who: 'nyxara', text: 'Choose one task that deserves to remain with you. Protect it. And then choose another that no longer deserves its place.' },
      { cue: 'choice-protect' }, { sfx: 'bell' },
      { who: 'tick', tags: '[pleased][softly]', text: 'A promise carried forward. The seal is recorded.', state: 'After protection accepted' },
      { cue: 'choice-release' },
      { who: 'nyxara', tags: '[thoughtfully]', text: 'One commitment protected. Another consciously released.', state: 'After release accepted' },
      { cue: 'null-fade' },
      { who: 'null', tags: '[weak][whispering]', text: 'Another choice… another beginning…' },
      { cue: 'clock-forward' },
      { who: 'aevaryn', tags: '[deeply][solemnly]', text: 'Then let the Turning begin again.' },
    ],
  },
  {
    id: 's18', act: 'Act VI · The Conscious Choice', title: 'The Last Hour',
    bg: null, mood: 'dawn', fx: ['stars', 'clock', 'realms'], cast: [{ who: 'nyxara', pos: 'left' }, { who: 'tick', pos: 'perch' }, { who: 'aevaryn', pos: 'center' }, { who: 'morvex', pos: 'right' }],
    beats: [
      { dir: 'The opening clock returns. Its hands now move forward.' },
      { cue: 'clock-show' }, { cue: 'clock-forward' }, { cue: 'thread' },
      { who: 'aevaryn', tags: '[solemnly][slowly]', text: 'Time was never yours to preserve. Nor was it yours to command.' },
      { who: 'aevaryn', tags: '[pause]', text: 'It was yours to experience. To direct. To transform through action.' },
      { who: 'morvex', tags: '[smoothly][playful]', text: 'And perhaps… to spend a little more carefully.' },
      { who: 'tick', tags: '[excited][laughing]', text: 'Or at the very least, stop giving those Drifters free accommodation!' },
      { who: 'nyxara', tags: '[laughing][softly]', text: 'One engine. Two worlds. One timeline. Every choice has a consequence.' },
      { who: 'nyxara', tags: '[long pause]', text: 'And now, traveller…' },
      { who: 'nyxara', tags: '[whispering][warmly]', text: 'The next hour belongs to you.' },
      { who: 'null', tags: '[weak][whispering][echoing]', text: 'For now…', distant: true },
      { sfx: 'bell' },
      { title: 'ENTROPY — The Myth of the Last Hour', sub: 'Time does not disappear. It is consumed.' },
    ],
  },
];

// Gives every spoken line a stable audio id: s04_tick_02 → audio/s04_tick_02.mp3
export function lineIds() {
  const out = [];
  for (const s of SCENES) {
    const n = {};
    s.beats.forEach((b, i) => {
      if (!b.who) return;
      n[b.who] = (n[b.who] || 0) + 1;
      b.id = `${s.id}_${b.who}_${String(n[b.who]).padStart(2, '0')}`;
      out.push({ scene: s.id, index: i, ...b });
    });
  }
  return out;
}
