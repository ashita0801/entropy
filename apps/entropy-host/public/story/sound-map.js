// Which sound file plays for each moment. Files live in audio/sfx/ (made by tools/prep-sfx.mjs from the owner's
// chosen sounds in audio/incoming/sfx-new and assets/incoming-bg, 2026-12-04).
// Keys are the names the engine asks for. A key that is not listed plays nothing (no synth stand-ins).
export const SFX = {
  // story moments
  heartbeat: 'heartbeat', tick1: 'tick', tick: 'tick', wind: 'wind', bell: 'bell', drum: 'boom',
  coin: 'coins', coins: 'coins', shatter: 'glass', whoosh: 'whoosh', flap: 'wings', chirp: 'raven',
  typing: 'quill', blow: 'breath_out', whisper: 'whisper', voices: 'whispers', gearturn: 'watch', chain: 'chains', descend: 'chains',
  book: 'paper', ledger: 'paper', rustle: 'rustle', contract: 'rustle', doors: 'circle', seal: 'stamp',
  select: 'click', confirm: 'correct', released: 'notify', warning: 'warning', ominous: 'tick',
  giggles: 'giggles', caught: 'snap', release: 'retrieve', squeak: 'squeak', reject: 'tap',
  rewind: 'spell', forward: 'spell', timeforward: 'spell', boundary: 'glow', shimmer: 'glow', ghost: 'glow', thread: 'whoosh2',
  shield: 'circle', nullin: 'hum', nullout: 'breath_in', stop: 'watch', scurry: 'scurry',
  // transitions
  t_gears: 'watch', t_iris: 'glow', t_irisGold: 'glow', t_zoom: 'whoosh2', t_astrolabe: 'glow',
  t_descend: 'chains', t_ink: 'whisper', t_bloom: 'bell',
};
// loops: the slow deep clock (a tick every second or so), kept low and soft
export const LOOPS = { ticking: 'ticking' };
// background bed per mood: long, low recordings (filtered to the low register so they never cover a voice).
// The second layer, when there is one, plays much quieter.
export const AMBIENCE = {
  void: [], // the prologue keeps its own silence, heartbeat and tick (owner asked for no background in scene 1)
  archive: ['bg_air'], spire: ['bg_wind'], alarm: ['bg_wind'],
  mischief: ['bg_air'], candle: ['bg_fire'], cosmic: ['bg_wind'], gold: ['bg_dungeon', 'bg_fire'],
  null: ['bg_null'], choice: ['bg_air'], dawn: ['bg_air'], // bg_null: owner's 30 s creepy tension bed (2026-12-04)
};
// scene-by-scene opening sounds removed by request: no scene plays a sting
export const SCENE_STING = {};
