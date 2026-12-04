import { CAST, BG, SCENES, lineIds } from './story.js';
import { World } from './world.js';
import { Actor, placeBubble } from './actors.js';
import { Hand } from './hand.js';
import { TRANSITION, coverScene, clearTransition } from './transitions.js';
import { Bank } from './sound.js';
const TRANSITION_SFX = { gears: 't_gears', zoom: 't_zoom', astrolabe: 't_astrolabe', descend: 't_descend', ink: 't_ink', bloom: 't_bloom', iris: 't_iris', irisGold: 't_irisGold' };

lineIds();
const $ = (s, el = document) => el.querySelector(s);
const stage = $('#stage'), world = $('#world'), castEl = $('#cast'), bubbles = $('#bubbles');
const caption = $('#caption'), sceneCard = $('#sceneCard'), titleCard = $('#titleCard'), curtain = $('#curtain');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const params = new URLSearchParams(location.search);
// Acts: ?act=prologue | 1 … 6 plays only that act as its own presentation.
export const ACTS = (() => {
  const keys = { Prologue: 'prologue', 'Act I': '1', 'Act II': '2', 'Act III': '3', 'Act IV': '4', 'Act V': '5', 'Act VI': '6' };
  const out = [];
  SCENES.forEach((sc, i) => { const name = sc.act.split(' · ')[0], title = sc.act.split(' · ')[1] || ''; const k = keys[name]; let a = out.find((x) => x.key === k); if (!a) out.push(a = { key: k, name, title, from: i, to: i }); a.to = i; });
  return out;
})();
const ACT = ACTS.find((a) => a.key === (params.get('act') || '').toLowerCase()) || null;
const UNTIL = SCENES.findIndex((x) => x.id === params.get('until'));
const START = SCENES.findIndex((x) => x.id === params.get('scene'));
const FIRST = ACT ? ACT.from : (UNTIL >= 0 && START >= 0 ? START : 0);
const LAST = UNTIL >= 0 ? (ACT ? Math.min(ACT.to, UNTIL) : UNTIL) : (ACT ? ACT.to : SCENES.length - 1);
const RETURN = (() => { const r = params.get('return'); return r && /^\/(?!\/)[\w\-./?=&%#]*$/.test(r) ? r : null; })();
// end of the requested range: back to the app if it asked, else the act card, else the full outro
// A card that waits for the visitor's click (app session): "Enter" after the prologue, "Enter Clockspire" at the end.
function gateCard(small, title, line, label, go, kind = 'gate-enter') {
  stopVoice(); bubbles.innerHTML = ''; caption.classList.remove('in'); // only the card remains on screen
  let card = $('#actEnd'); if (!card) { card = document.createElement('section'); card.id = 'actEnd'; stage.appendChild(card); }
  card.className = kind;
  card.innerHTML = `<div class="gate-art" aria-hidden="true"></div><div class="gate-rays" aria-hidden="true"></div><small>${small}</small><h2>${title}</h2>${line ? `<p>${line}</p>` : ''}<div class="ae-btns"><button type="button" id="gateGo"></button></div>`;
  requestAnimationFrame(() => card.classList.add('in'));
  const btn = $('#gateGo', card); btn.textContent = label; btn.focus(); // label may come from the URL: text only
  // walking into the Clockspire keeps the tower on screen until the light takes over (no flash of the film behind)
  btn.addEventListener('click', () => { if (kind !== 'gate-spire') card.classList.remove('in'); go(); }, { once: true });
}
function rangeEnd() {
  // ?returnlabel=… : the visitor chooses when to go on (e.g. "Enter Clockspire"), nothing jumps away by itself
  if (RETURN && params.get('returnlabel')) {
    // the doors of the Archive open onto the Clockspire: the tower rises behind the card, then the visitor walks in
    return gateCard('Beyond the archive doors', 'The Clockspire', 'Time, attention and the promises you keep.', params.get('returnlabel'), () => {
      document.body.classList.add('entering');
      $('#skipIntro')?.remove();
      try { sessionStorage.setItem('entropy.arriving', '1'); } catch { /* the app simply opens without the light */ }
      setTimeout(() => location.replace(RETURN), state.reduce ? 200 : 1400); // replace: Back never replays the film
    }, 'gate-spire');
  }
  if (RETURN) { window.parent?.postMessage({ type: 'entropy-story-done', scene: SCENES[LAST].id }, location.origin); leaveFilm(RETURN); return; }
  if (ACT && ACT.key !== '6') return actEnd();
  if (LAST < SCENES.length - 1) return actEnd();
  outro();
}

const prefs = JSON.parse(localStorage.getItem('entropy-pres') || '{}');
const state = {
  scene: 0, beat: -1, auto: prefs.auto ?? true, muted: prefs.muted ?? false, vol: prefs.vol ?? 1,
  subs: prefs.subs ?? true, tags: prefs.tags ?? false,
  reduce: prefs.reduce ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
  micSens: prefs.micSens ?? 7,
  token: 0, timer: null, audio: null, started: false, audioFiles: new Map(), actors: [],
};
const save = () => localStorage.setItem('entropy-pres', JSON.stringify({ auto: state.auto, muted: state.muted, vol: state.vol, subs: state.subs, tags: state.tags, reduce: state.reduce, micSens: state.micSens }));
// Leaving a film for the app (app session): the words go, the sound fades, the picture sinks into night
// with a last golden glint, and the app fades back in from that same night. Never a hard cut.
let leavingFilm = false;
function leaveFilm(url) {
  if (leavingFilm) return; leavingFilm = true;
  try { stopVoice(); } catch { /* not started */ }
  bubbles.innerHTML = ''; caption.classList.remove('in');
  try { const c = Sfx.ctx; if (c && Sfx.master) { Sfx.master.gain.cancelScheduledValues(c.currentTime); Sfx.master.gain.setValueAtTime(Sfx.master.gain.value, c.currentTime); Sfx.master.gain.linearRampToValueAtTime(0, c.currentTime + 1); } } catch { /* no audio */ }
  $('#skipIntro')?.remove(); $('#soundOn')?.remove();
  try { sessionStorage.setItem('entropy.arriving', 'night'); } catch { /* the app simply opens */ }
  document.body.classList.add('leaving-film');
  setTimeout(() => location.replace(url), state.reduce ? 150 : 1300); // replace: Back never replays the film
}
// The browser blocked sound (no click yet on this page): one small button turns it on for the rest of the film.
function soundChip() {
  if ($('#soundOn')) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'soundOn'; b.textContent = 'Enable sound';
  b.addEventListener('click', () => { try { Sfx.init(); Bank.ctx?.resume?.(); } catch { /* no audio */ } b.remove(); });
  document.body.appendChild(b);
}
// ?skip=<path> (app session): a "Skip intro" button is on screen the whole time; it goes straight on.
const SKIP = (() => { const r = params.get('skip'); return r && /^\/(?!\/)[\w\-./?=&%#]*$/.test(r) ? r : null; })();
if (SKIP) {
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'skipIntro'; b.textContent = 'Skip intro';
  b.addEventListener('click', () => leaveFilm(SKIP));
  document.body.appendChild(b);
}
// Reduced motion (the computer's "animation effects" setting, or a saved choice) stills the whole film.
// Say so plainly and offer to turn the animations on, instead of silently showing a frozen story (app session).
if (state.reduce) {
  const chip = document.createElement('button');
  chip.type = 'button'; chip.id = 'motionOn';
  chip.textContent = 'Animations are off (reduced motion). Turn them on';
  chip.style.cssText = 'position:fixed;top:14px;right:14px;z-index:60;padding:.55rem 1rem;border-radius:99px;cursor:pointer;border:1px solid rgba(243,207,122,.8);background:rgba(20,12,30,.9);color:#f3cf7a;font:600 .8rem system-ui,sans-serif;letter-spacing:.04em';
  chip.addEventListener('click', () => { state.reduce = false; save(); location.reload(); });
  document.body.appendChild(chip);
}
// ?present = final show: no control bar, no HUD. Otherwise the bar appears near the bottom edge.
if (params.has('present')) document.body.classList.add('present');
// Dialogue only, by request: no effects, no background, no transition sounds. Add ?sfx to hear them again for testing.
const VOICE_ONLY = params.has('nosfx'); // sound effects and backgrounds are on; ?nosfx plays the dialogue only

/* ═══════════════ Kiro ghost (drawn in SVG: white body, dark oval eyes, wavy hem) */
function ghostSVG() {
  return `<svg viewBox="0 0 120 150" aria-hidden="true"><g class="body">
    <path d="M60 6C29 6 12 31 12 63v68c0 6 6 9 11 4l9-9 10 11c4 4 9 4 13 0l5-6 5 6c4 4 9 4 13 0l10-11 9 9c5 5 11 2 11-4V63C108 31 91 6 60 6z" fill="#fff" fill-opacity=".92"/>
    <path d="M60 6C29 6 12 31 12 63v68c0 6 6 9 11 4l9-9 10 11c4 4 9 4 13 0l5-6 5 6c4 4 9 4 13 0l10-11 9 9c5 5 11 2 11-4V63C108 31 91 6 60 6z" fill="none" stroke="#e9dcff" stroke-width="2"/>
    <ellipse class="eye" cx="46" cy="62" rx="7" ry="11" fill="#1b1030"/>
    <ellipse class="eye" cx="76" cy="62" rx="7" ry="11" fill="#1b1030"/>
    <ellipse cx="44" cy="58" rx="2.2" ry="3" fill="#fff"/><ellipse cx="74" cy="58" rx="2.2" ry="3" fill="#fff"/>
  </g></svg>`;
}
function makeGhost(cls, vars = {}) {
  const g = document.createElement('div'); g.className = `kghost ${cls}`; g.innerHTML = ghostSVG();
  for (const [k, v] of Object.entries(vars)) g.style.setProperty(k, v);
  return g;
}
function kiroweenSky(root) {
  const box = $('.kw-ghosts', root); box.innerHTML = '';
  box.appendChild(makeGhost('kw-hero'));
  for (let i = 0; i < 7; i++) {
    const fromLeft = i % 2 === 0;
    box.appendChild(makeGhost('kw-drift', {
      '--s': `${rand(40, 90)}px`, left: fromLeft ? '-8%' : '100%', top: `${rand(8, 80)}%`,
      '--dx': `${fromLeft ? rand(70, 110) : -rand(70, 110)}vw`, '--d': `${rand(12, 22)}s`, '--delay': `${-rand(0, 18)}s`, '--o': rand(.25, .5).toFixed(2),
    }));
  }
}
// The little Kiro ghost peeks in from a side, at chosen story moments and now and then.
function ghostPeek(side = pick(['left', 'right'])) {
  if (!state.started || state.reduce || document.documentElement.classList.contains('later-scene')) return;
  const g = makeGhost('peek side', { '--s': `${rand(64, 96)}px`, '--o': rand(.45, .62).toFixed(2), '--d': `${rand(6.5, 8.5)}s`, '--dx': `${side === 'left' ? 70 : -70}px` });
  g.style[side] = '-30px'; g.style.top = `${rand(28, 62)}%`; g.dataset.side = side;
  $('#ghosts').appendChild(g); Sfx.play('ghost', .25); setTimeout(() => g.remove(), 10000);
}
const GHOST_MOMENTS = { s02: 3500, s04: 9000, s07: 4000, s09: 6000, s10: 7000, s13: 5000, s15: 4000, s17: 8000, s18: 9000 };
// Owner: no ghosts in the films opened from the app (later scenes); they belong to the Kiroween opening.
function ghostLoop() { if (document.documentElement.classList.contains('later-scene')) return; setTimeout(() => { ghostPeek(); ghostLoop(); }, rand(40000, 70000)); }

/* ═══════════════ sound: synthesised effects + recorded voice lines */
const Sfx = {
  ctx: null, master: null, rainNode: null, ambience: null,
  init() { if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.level(); Bank.init(this.ctx, this.master);
    if (!VOICE_ONLY) Bank.preload(['bell', 'coin', 'whoosh', 'flap', 'land', 'heartbeat', 'drum', 't_iris', 't_gears', 't_zoom', 'typing', 'seal', 'select']); },
  level() { if (this.master) this.master.gain.value = state.muted ? 0 : state.vol * 0.6; },
  env(node, t, a, d, peak) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); node.connect(g); g.connect(this.master); return g; },
  tone(freq, dur, type = 'sine', peak = .3, at = 0) { const t = this.ctx.currentTime + at; const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq; this.env(o, t, .005, dur, peak); o.start(t); o.stop(t + dur + .1); return o; },
  noise(dur, peak = .2, filter = 1200, at = 0) {
    const t = this.ctx.currentTime + at; const len = Math.ceil(this.ctx.sampleRate * dur); const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = this.ctx.createBufferSource(); s.buffer = buf; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filter; s.connect(f); this.env(f, t, .01, dur, peak); s.start(t); return s;
  },
  play(name, vol = 1) {
    if (VOICE_ONLY || !this.ctx || state.muted) return;
    // only the owner's recorded sounds play; a moment with no recorded sound stays silent (no synth stand-ins)
    if (name === 'rain') { Bank.loop('rain', true, .35); return; }
    Bank.play(name, vol); return;
    const c = this.ctx;
    switch (name) {
      case 'tick': this.tone(2400, .04, 'square', .07); this.noise(.03, .08, 4000); break;
      case 'heartbeat': for (let i = 0; i < 3; i++) { this.tone(55, .25, 'sine', .7, i * 1.1); this.tone(48, .3, 'sine', .5, i * 1.1 + .28); } break;
      case 'bell': [523, 1046, 1568, 2093].forEach((f, i) => this.tone(f * .5, 3.5 - i * .6, 'sine', .18 / (i + 1))); break;
      case 'drum': for (let i = 0; i < 14; i++) this.noise(.08, .12 + i * .02, 180, i * .06); this.tone(42, 1.8, 'sine', .9, .9); break;
      case 'coin': this.tone(1800, .25, 'triangle', .15); this.tone(2600, .35, 'triangle', .1, .07); break;
      case 'shatter': for (let i = 0; i < 10; i++) this.tone(rand(1500, 4200), rand(.2, .6), 'triangle', .05, i * .03); this.noise(.5, .15, 5000); break;
      case 'whoosh': this.noise(1.2, .25, 600); break;
      case 'gearturn': for (let i = 0; i < 9; i++) { this.noise(.05, .14, 1800, i * .12); this.tone(90, .12, 'square', .05, i * .12); } break;
      case 'chain': for (let i = 0; i < 12; i++) this.tone(rand(1800, 3200), .08, 'triangle', .05, i * .07 + rand(0, .03)); this.noise(1, .1, 400); break;
      case 'flap': for (let i = 0; i < 5; i++) this.noise(.06, .1, 700, i * .13); break;
      case 'typing': for (let i = 0; i < 12; i++) this.noise(.02, .12, 3000, i * rand(.08, .16)); break;
      case 'blow': this.noise(1.1, .35, 900); break;
      case 'whisper': this.noise(2.4, .05, 2600); break;
      case 'rain': {
        if (this.rainNode) return; const len = c.sampleRate * 4; const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < .002 ? 1 : .25);
        const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; const g = c.createGain(); g.gain.value = .05;
        s.connect(f); f.connect(g); g.connect(this.master); s.start(); this.rainNode = { s, g }; break;
      }
    }
  },
  stopRain() { Bank.loop('rain', false); if (this.rainNode) { const { s, g } = this.rainNode; g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 2); setTimeout(() => s.stop(), 2200); this.rainNode = null; } },
  setAmbience(mood) {
    if (!this.ctx || VOICE_ONLY) return;
    Bank.setBed(mood); return; // recorded backgrounds only
    if (Bank.setBed(mood)) { if (this.ambience) { const a = this.ambience; a.g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 2); setTimeout(() => a.o.forEach((o) => o.stop()), 2200); this.ambience = null; } return; }
    if (this.ambience) { const a = this.ambience; a.g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 2); setTimeout(() => a.o.forEach((o) => o.stop()), 2200); }
    const base = { void: 55, archive: 73, spire: 65, alarm: 69, mischief: 82, candle: 98, cosmic: 49, gold: 61, null: 41, choice: 55, dawn: 65 }[mood] || 55;
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(.05, this.ctx.currentTime + 3); g.connect(this.master);
    const o = [1, 1.5, 2.01].map((m) => { const x = this.ctx.createOscillator(); x.type = 'sine'; x.frequency.value = base * m; const xg = this.ctx.createGain(); xg.gain.value = 1 / (m * 2); x.connect(xg); xg.connect(g); x.start(); return x; });
    this.ambience = { g, o };
  },
};
let tickTimer = null;
function ticking(on) { clearInterval(tickTimer); if (VOICE_ONLY) return; if (Bank.ctx) Bank.loop('ticking', on, .22); }

async function loadAudioList() {
  try {
    // local viewer lists the folder live; inside the app (no viewer) the static manifest is used instead
    let r = await fetch('__audio').catch(() => null);
    if (!r || !r.ok || !(r.headers.get('content-type') || '').includes('json')) r = await fetch('audio/manifest.json');
    if (!r.ok) return;
    for (const f of await r.json()) { const id = f.replace(/\.(mp3|wav|ogg|m4a|webm)$/i, ''); state.audioFiles.set(id, `audio/${f}`); }
  } catch { /* file:// or no server: lines fall back to timed subtitles */ }
  // when each clip is actually speaking (tools/voice/timing.mjs); the text types only during those parts
  try { const t = await fetch('audio/timing.json'); if (t.ok) state.voiceTiming = await t.json(); } catch { /* no timing: even spread */ }
}

/* ═══════════════ props */
function prop(cls, html = '', tag = 'div') { const el = document.createElement(tag); el.className = `prop ${cls}`; el.innerHTML = html; world.appendChild(el); return el; }
const show = (el, ms = 60) => el && setTimeout(() => el.classList.add('show'), ms);
const spin = (dur, rev = false) => `<animateTransform attributeName="transform" type="rotate" from="${rev ? 360 : 0}" to="${rev ? 0 : 360}" dur="${dur}s" repeatCount="indefinite"/>`;

// Clock built from square layers; each layer spins about its own centre on the GPU, so hands stay centred
// and the browser never has to repaint the SVG while it turns.
const L = (inner, cls = '', vb = '-200 -200 400 400') => `<div class="cl ${cls}"><svg viewBox="${vb}">${inner}</svg></div>`;
function handsSVG() {
  return L('<path d="M-4.5 10 L-2 -70 L0 -80 L2 -70 L4.5 10Z" fill="#f3cf7a"/>', 'hh')
    + L('<path d="M-3 12 L-1.2 -128 L0 -140 L1.2 -128 L3 12Z" fill="#fff3d0"/>', 'hm')
    + L('<path d="M-1 22 L-.6 -150 L.6 -150 L1 22Z" fill="#e8b45a"/><circle cy="-118" r="4" fill="none" stroke="#e8b45a" stroke-width="1.5"/>', 'hs')
    + L('<circle r="8" fill="#f3cf7a"/><circle r="3.4" fill="#2a1a08"/>');
}
function clockSVG() {
  let ticks = '', glyphs = '', runes = '';
  for (let i = 0; i < 60; i++) { const a = i * 6 * Math.PI / 180, r1 = 182, r2 = i % 5 ? 174 : 164; ticks += `<line x1="${Math.sin(a) * r1}" y1="${-Math.cos(a) * r1}" x2="${Math.sin(a) * r2}" y2="${-Math.cos(a) * r2}" stroke="#f3cf7a" stroke-width="${i % 5 ? 1 : 2.5}"/>`; }
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { const a = i * 30 * Math.PI / 180; glyphs += `<text x="${Math.sin(a) * 140}" y="${-Math.cos(a) * 140 + 6}" fill="#f3cf7a" font-size="17" text-anchor="middle" font-family="serif">${s}</text>`; });
  '☉☽♄♃♂♀☿✶⚶⚷'.split('').forEach((s, i, a) => { const t = i / a.length * Math.PI * 2; runes += `<text x="${Math.sin(t) * 100}" y="${-Math.cos(t) * 100 + 5}" fill="#d7b8ff" font-size="14" text-anchor="middle">${s}</text>`; });
  return L(`<defs><radialGradient id="cg"><stop offset="0" stop-color="#3a2410" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
      <circle r="195" fill="url(#cg)"/><circle r="186" fill="none" stroke="#f3cf7a" stroke-width="1.5"/>${ticks}`, 'face')
    + L(`<circle r="155" fill="none" stroke="#c9973f" stroke-width="1" stroke-dasharray="2 6"/>${glyphs}`, 'r2')
    + L(`<circle r="118" fill="none" stroke="#d7b8ff" stroke-opacity=".5"/>${runes}<circle r="82" fill="none" stroke="#f3cf7a" stroke-opacity=".4" stroke-dasharray="10 4"/>`, 'r3')
    + `<div class="hands">${handsSVG()}</div>`
    + L('<path class="crack" d="M-20 -190 L-6 -120 L-30 -60 L4 -10 L-12 50 L18 120 L0 192"/><path class="crack" d="M-6 -120 L40 -96 L70 -110 M4 -10 L-60 10 L-110 -4 M18 120 L70 140"/>', 'cracks');
}
function gearSVG(teeth = 12) {
  let d = ''; const R = 48, r = 40;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2, s = Math.PI / teeth; [[a - s * .9, r], [a - s * .5, R], [a + s * .5, R], [a + s * .9, r]].forEach(([t, rr], j) => { d += `${i === 0 && j === 0 ? 'M' : 'L'}${(Math.cos(t) * rr).toFixed(1)} ${(Math.sin(t) * rr).toFixed(1)} `; }); }
  return `<svg viewBox="-50 -50 100 100"><path d="${d}Z" fill="none" stroke="#c9973f" stroke-width="2.4"/><circle r="24" fill="none" stroke="#c9973f" stroke-width="2"/><circle r="6" fill="#c9973f"/>${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="0" y1="0" x2="${Math.cos(i * 1.047) * 24}" y2="${Math.sin(i * 1.047) * 24}" stroke="#c9973f" stroke-width="2"/>`).join('')}</svg>`;
}
// distant celestial rings: slow, faint midground on every realm (each ring its own GPU layer)
function ringsSVG() {
  const R = (inner, cls) => `<div class="ringl ${cls}"><svg viewBox="-500 -500 1000 1000">${inner}</svg></div>`;
  return R('<ellipse rx="470" ry="150" fill="none" stroke="#f3cf7a" stroke-opacity=".22" stroke-width="1.2" stroke-dasharray="1 9" opacity=".5"/>', 'a')
    + R('<ellipse rx="380" ry="380" fill="none" stroke="#9fe3ff" stroke-opacity=".12" stroke-width="1" stroke-dasharray="40 14 2 14" opacity=".5"/>', 'b')
    + R('<ellipse rx="300" ry="90" fill="none" stroke="#d7b8ff" stroke-opacity=".18" transform="rotate(-18)" opacity=".45"/>', 'c');
}

const Props = {};
const builders = {
  clock() { Props.clock = prop('clock avoid', clockSVG()); }, // 'avoid': speech boxes stay off the clock face
  gears() {
    [[2, 8, 26, 34, 1], [-4, 52, 20, 22, -1], [80, 4, 22, 28, -1], [86, 50, 30, 40, 1], [10, 72, 14, 16, 1], [70, 74, 12, 14, -1]].forEach(([x, y, s, d, dir]) => {
      const g = prop('gear', gearSVG(10 + (s | 0) % 6)); Object.assign(g.style, { left: `${x}%`, top: `${y}%`, width: `${s}vmin`, height: `${s}vmin` }); g.style.setProperty('--d', `${d}s`); g.style.setProperty('--dir', dir > 0 ? 'normal' : 'reverse');
    });
  },
  books() {
    for (let i = 0; i < 12; i++) { const b = prop('book'); Object.assign(b.style, { left: `${rand(30, 70)}%`, top: `${rand(6, 40)}%` }); b.style.setProperty('--r', `${rand(-25, 25)}deg`); b.style.setProperty('--d', `${rand(5, 10)}s`); b.style.animationDelay = `${-rand(0, 8)}s`; b.style.scale = rand(.5, 1.1).toFixed(2); }
    Props.tome = prop('tome avoid', `<div class="page l"><div class="glyphs">${'ᚠᚢᚦᚨᚱᚲ ✶ ☉ ☽ '.repeat(30)}</div></div><div class="page r"><div class="glyphs">${'⟡ ᛟᛞ ᛗᛚ ✦ '.repeat(30)}</div></div><div class="page flip"></div>`);
    Props.doors = prop('doors', '<i></i><i></i>');
  },
  ledger() {
    Props.ledger = prop('panel avoid', `<h4>Ledger of Hours</h4><div class="rows"></div><div class="quill" aria-hidden="true"><svg viewBox="0 0 34 92"><defs><linearGradient id="qv" x1="0" x2="1"><stop offset="0" stop-color="#1a1a24"/><stop offset=".5" stop-color="#4a4e5e"/><stop offset="1" stop-color="#22232d"/></linearGradient><linearGradient id="qn" x1="0" x2="1"><stop offset="0" stop-color="#8a5a1c"/><stop offset=".5" stop-color="#f1cf7c"/><stop offset="1" stop-color="#8a5a1c"/></linearGradient></defs>
        <path d="M17 2 C 30 14, 31 40, 20 66 L 17 70 L 14 66 C 3 40, 4 14, 17 2 Z" fill="url(#qv)" stroke="#9aa3b5" stroke-width=".4"/>
        <path d="M17 6 L 17 72" stroke="#c8ccd6" stroke-width=".8"/>
        ${Array.from({ length: 9 }, (_, i) => `<path d="M17 ${12 + i * 6} l ${-8 + i * .5} 5 M17 ${12 + i * 6} l ${8 - i * .5} 5" stroke="#9aa3b5" stroke-width=".3" opacity=".7"/>`).join('')}
        <path d="M14.5 70 L 19.5 70 L 18 84 L 17 91 L 16 84 Z" fill="url(#qn)" stroke="#5a3a10" stroke-width=".3"/><path d="M17 78 L 17 90" stroke="#5a3a10" stroke-width=".35"/><circle cx="17" cy="78" r=".9" fill="#5a3a10"/></svg></div><div class="seal">✶</div>`);
    show(Props.ledger, 400);
  },
  priority() {
    Props.priority = prop('priority avoid', ['Low', 'Medium', 'High'].map((p, i) => `<div class="col ${['lo', 'mid', 'hi'][i]}"><h5>${p}</h5>${[['Sort old letters', 'Water the ferns'], ['Plan the week', 'Call the bank'], ['Finish the map', 'Pay the rent']][i].map((t) => `<div class="card">${t}</div>`).join('')}</div>`).join(''));
    show(Props.priority, 300);
  },
  dial() {
    let marks = ''; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; marks += `<line x1="${200 + Math.sin(a) * 170}" y1="${200 - Math.cos(a) * 170}" x2="${200 + Math.sin(a) * (i % 6 ? 160 : 148)}" y2="${200 - Math.cos(a) * (i % 6 ? 160 : 148)}" stroke="#f3cf7a" stroke-width="${i % 6 ? 1 : 3}"/>`; }
    Props.dial = prop('dial avoid', `<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="180" fill="rgba(15,10,24,.72)" stroke="#f3cf7a" stroke-width="2"/>${marks}
      <g><path d="M200 200 L200 30 A170 170 0 0 1 285 53 Z" fill="rgba(243,207,122,.12)"/><animateTransform attributeName="transform" type="rotate" from="0 200 200" to="360 200 200" dur="6s" repeatCount="indefinite"/></g>
      <circle cx="200" cy="200" r="60" fill="rgba(243,207,122,.08)" stroke="#f3cf7a"/><text class="label" x="200" y="196">NOW</text><text class="label" x="200" y="216" style="font-size:10px;opacity:.7">24 H HORIZON</text>
      <circle class="mk m1" cx="200" cy="44" r="9" fill="#f3cf7a" style="transform:rotate(150deg)"/><circle class="mk m2" cx="200" cy="44" r="7" fill="#d7b8ff" style="transform:rotate(250deg)"/><circle class="mk m3" cx="200" cy="44" r="6" fill="#9fe3ff" style="transform:rotate(310deg)"/></svg>`);
    show(Props.dial, 300);
  },
  drifters() {
    Props.drifters = [];
    Hand.prewarm(); // load the hand model now (already started in scene 6 when the film runs in order)
    Props.handBtn = prop('hand-btn avoid show', `<button>✋ Catch them with your hand</button><small>Uses your camera on this computer only. Nothing is recorded.</small>`);
    $('button', Props.handBtn).addEventListener('click', (e) => {
      e.stopPropagation(); const msg = $('small', Props.handBtn);
      if (Hand.on) { Hand.stop(); e.target.textContent = '✋ Catch them with your hand'; return; }
      e.target.textContent = '✋ Stop hand tracking';
      let prev = 'none';
      Hand.start((x, y, st) => {
        if (!Props.drifters) return;
        let best = null, bd = 1e9;
        for (const d of Props.drifters) { if (d.caught) continue; const s = (d.w ||= d.el.offsetWidth) * d.size; const dd = Math.hypot(d.x + s / 2 - x, d.y + s / 2 - y); d.lock = false; if (dd < bd) { bd = dd; best = d; } }
        // generous reach: near enough, the Drifter is "locked", slows and leans towards your hand
        if (best && bd < 190) { best.lock = true; best.hx = x; best.hy = y; }
        Props.drifters.forEach((d) => d.el.classList.toggle('locked', !!d.lock));
        if (st === 'pinch' && prev !== 'pinch') {
          if (best && best.lock) catchDrifter(best);
          else { const el = document.elementFromPoint(x, y)?.closest('.choices button'); el?.click(); }
        }
        prev = st;
      }, (t) => { msg.textContent = t; });
    });
  },
  candle() {
    Props.candle = prop('candle', `<div class="glow"></div><div class="wax"><i class="drip"></i></div><div class="wick"></div>
      <div class="flame clickable" title="Blow out the candle"><i class="outer"></i><i class="mid"></i><i class="core"></i><i class="blue"></i></div>`);
    $('.flame', Props.candle).addEventListener('click', () => cues['candle-out']());
    Props.mic = prop('mic avoid', `<button class="go">🎤 Blow on the candle</button><span class="meter"><i></i><b></b></span>
      <label>Sensitivity <input type="range" min="1" max="10" step="1" value="${state.micSens}"></label><small class="msg">Click the flame if you prefer.</small>`);
    $('button', Props.mic).addEventListener('click', listenForBreath);
    $('input', Props.mic).addEventListener('input', (e) => { state.micSens = +e.target.value; save(); });
    flameLife();
  },
  astrolabe() { Props.astro = prop('astro', '<div class="ring"></div><div class="ring"></div><div class="ring"></div><div class="ring future"></div><div class="core"></div>'); show(Props.astro, 200); },
  chain() { Props.chain = prop('chain'); },
  treasury() {
    Props.treasury = prop('panel avoid', `<h4>Ledger of Resources</h4>
      <div class="row"><span>Balance</span><b class="bal">₲ 1,240</b></div>
      <div class="row"><span>＋ Commission · Dec 1</span><span>₲ 900</span></div>
      <div class="row"><span>− Lantern oil · Dec 2</span><span>₲ 60</span></div><div class="more"></div>`);
  },
  budget() {
    const C = 2 * Math.PI * 150;
    Props.budget = prop('budget avoid', `<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="150" fill="rgba(15,10,24,.6)" stroke="rgba(243,207,122,.25)" stroke-width="18"/>
      <circle class="arc" cx="200" cy="200" r="150" fill="none" stroke="#f3cf7a" stroke-width="18" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 200 200)" style="filter:drop-shadow(0 0 10px #f3cf7a)"/>
      <text x="200" y="185" font-size="16" letter-spacing="4">BOUNDARY</text><text class="pct" x="200" y="230" font-size="46">0%</text><text x="200" y="262" font-size="13" opacity=".7">spent of intended</text></svg>`);
  },
  contracts() {
    const names = [['Lumen+', '₲ 9 / month'], ['Scroll Club', '₲ 4 / month'], ['Echo Radio', '₲ 3 / month'], ['Vault Cloud', '₲ 12 / month'], ['Raven Post', '₲ 2 / month']];
    Props.contracts = prop('contracts', names.map(([n, p]) => `<div class="contract" style="--h:${rand(10, 22)}vh;--d:${rand(5, 8)}s;animation-delay:${-rand(0, 6)}s"><div class="sheet">CONTRACT<b>${n}</b>${p}<br/><small>renews quietly</small><div class="mini-seal"></div></div></div>`).join(''));
  },
  realms() {
    // The Two Realms: Clockspire fills the left of the sky and the Gilded Abyss the right, meeting at a golden seam
    const split = ['s15', 's18'].includes(scene().id);
    if (split) { const tw = document.createElement('div'); tw.className = 'prop twoworlds'; $('#bg').after(tw); tw.innerHTML = `<div class="half l" style="background-image:url(${BG.clockspire.src})"><b>Clockspire</b></div>
      <div class="half r" style="background-image:url(${BG.abyss.src})"><b>Gilded Abyss</b></div><div class="seam"></div>`; } // sits right above the background, behind the characters
    Props.realms = prop('realms', `<svg class="thread" viewBox="0 0 1000 600" preserveAspectRatio="none"><path d="M310 175 C 400 70, 600 70, 690 175"/><path d="M310 175 C 420 250, 580 250, 690 175" style="opacity:.5"/></svg>
      <div class="portal avoid p-spire" style="background-image:url(${BG.clockspire.src})" data-label="Clockspire"></div>
      <div class="portal avoid p-obs" style="background-image:url(${BG.observatory.src})" data-label="Observatory"></div>
      <div class="portal avoid p-abyss" style="background-image:url(${BG.abyss.src})" data-label="Gilded Abyss"></div>`);
    if (split) Props.realms.classList.add('split');
  },
  whispers() {
    const words = ['later…', 'tomorrow…', 'not today', 'one more day', 'it can wait', 'tomorrow always does'];
    const spawn = () => { if (!Props.whispersOn) return; const w = document.createElement('div'); w.className = 'whisper'; w.textContent = pick(words); const left = Math.random() < .5;
      Object.assign(w.style, { top: `${rand(10, 70)}%`, left: left ? `${rand(-5, 20)}%` : `${rand(55, 80)}%` }); w.style.setProperty('--dx', `${left ? rand(10, 30) : -rand(10, 30)}vw`); w.style.setProperty('--d', `${rand(9, 14)}s`);
      world.appendChild(w); setTimeout(() => w.remove(), 15000); Sfx.play('whisper'); Props.whisperT = setTimeout(spawn, rand(2200, 4200)); };
    Props.whispersOn = true; spawn();
  },
  // little candle clusters on the floor between characters and the centre
  candles() {
    const spots = [[34, 2, 1], [66, 2, .9]];
    spots.forEach(([x, y, s], k) => {
      const c = prop('fcandles', [0, 1, 2].map((i) => { const h = [17, 12, 8][(i + k) % 3]; return `<span class="fc" style="--h:${h}vh;--dl:${-rand(0, 2).toFixed(2)}s;--dur:${rand(1.1, 1.8).toFixed(2)}s"><i class="fl"></i></span>`; }).join(''));
      Object.assign(c.style, { left: `${x}%`, bottom: `${y}vh` }); c.style.scale = s;
    });
  },
  choice() { Props.choice = prop('choice-pair avoid', `<div class="card keep"><small>Commitment</small>Finish the Observatory map<div class="seal gold">✶</div></div><div class="card drop"><small>Commitment</small>Reorganise every drawer, again</div>`); },
  stars() {}, dust() {}, embers() {}, coins() {},
};

/* ═══════════════ cues: scripted visual moments */
const writeRow = (panel, html) => { const r = document.createElement('div'); r.className = 'row write'; r.innerHTML = html; $('.rows, .more', panel).appendChild(r); };
const actor = (who) => state.actors.find((a) => a.who === who);
const tickReact = (k) => actor('tick')?.react(k);
const cues = {
  gather() { World.gather(); ticking(true); },
  'clock-show'() { if (!Props.clock) builders.clock(); show(Props.clock, 50); },
  notifications() {
    const msgs = ['🔔 12 new notifications', '⏰ Reminder snoozed', '📅 Meeting moved', '▶ Autoplay next episode', '🛒 Subscription renewed', '📌 Task postponed again', '💬 47 unread', '⏳ Due yesterday',
      '🔁 Free trial ends today', '📺 Just one more episode', '✉️ 3 drafts unsent', '🏋️ Gym — skipped', '📚 Course 12% complete', '💳 ₲ 9 charged quietly'];
    msgs.forEach((m, i) => setTimeout(() => { const n = document.createElement('div'); n.className = 'notif'; n.textContent = m; Object.assign(n.style, { left: `${rand(6, 76)}%`, top: `${rand(12, 74)}%` }); world.appendChild(n); setTimeout(() => n.remove(), 3600); }, i * 300));
    // calendar pages tear off and fall into the dark
    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    for (let i = 0; i < 9; i++) setTimeout(() => { const c = document.createElement('div'); c.className = 'cal'; c.innerHTML = `<b>${days[i % 7]}</b><span>${3 + i}</span>`; Object.assign(c.style, { left: `${rand(10, 85)}%`, top: `${rand(5, 30)}%` }); c.style.setProperty('--rot', `${rand(-60, 60)}deg`); world.appendChild(c); setTimeout(() => c.remove(), 4200); }, 600 + i * 380);
    // an endless feed scrolls past behind the rings
    const feed = prop('feed', Array.from({ length: 18 }, (_, i) => `<p>${pick(['♥ 2.1k', '↻ shared', '▶ 0:14', '… see more', '★ trending', '🔔 new'])} · ${pick(['later', 'tomorrow', 'after this', 'one more', 'soon'])}</p>`).join(''));
    setTimeout(() => feed.remove(), 6000);
  },
  'aev-vision'() { // Act I: the Keeper is seen far away, as a veiled light in the archive
    Props.vision = prop('vision avoid', `<img src="assets/bg/veiled.webp" alt="">`); show(Props.vision, 30);
  },
  'aev-closeup'() { // Act II opens on the Keeper's face: eyes closed, then open
    const c = prop('closeup', `<img class="cl" src="assets/motion/aevaryn/03.webp" alt=""><img class="op" src="assets/motion/aevaryn/01.webp" alt="">`);
    show(c, 30); setTimeout(() => c.classList.add('open'), 1900); setTimeout(() => c.classList.add('leave'), 5200); setTimeout(() => c.remove(), 7200);
  },
  'null-rise'() {
    const a = actor('null');
    if (a) { a.rise(); Sfx.play('nullin', .9); const r = a.bodyRect(); World.sink(r.left + r.width / 2, r.top + r.height * .35); stage.classList.add('null-near'); return; }
    // prologue: The Null forms behind the clock
    Props.sil = prop('silhouette', `<img src="assets/motion/null/01.webp" alt=""><img class="b" src="assets/motion/null/02.webp" alt="">`); show(Props.sil, 50); Sfx.play('whisper');
  },
  fracture() { Sfx.play('stop'); Props.clock?.classList.add('fractured'); stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 1300); World.burst(innerWidth / 2, innerHeight * .46, '255,240,200', 140, 7); ticking(false); Sfx.stopRain(); },
  'book-open'() { Sfx.play('book'); show(Props.tome); },
  doors() { const d = Props.doors; d.classList.add('show'); setTimeout(() => d.classList.add('open'), 200); Sfx.play('doors'); },
  'ledger-write'() { Sfx.play('typing');
    const p = Props.ledger; if (!p) return;
    writeRow(p, `<span>Finish the Observatory map</span><span class="pri">High</span>`);
    setTimeout(() => writeRow(p, `<span>Due · Thu, 4 Dec, 18:00</span><span>⌛</span>`), 2400);
  },
  'ledger-seal'() { Sfx.play('seal'); const s = $('.seal', Props.ledger); s?.classList.add('stamp'); $('.quill', Props.ledger)?.remove(); Sfx.play('coin'); const r = Props.ledger.getBoundingClientRect(); World.burst(r.right - 40, r.bottom, '243,207,122', 50, 3); tickReact('curious'); },
  'priority-low'() { Sfx.play('select'); Props.priority.querySelector('.lo').classList.add('lit'); },
  'priority-mid'() { Sfx.play('select'); Props.priority.querySelector('.lo').classList.remove('lit'); Props.priority.querySelector('.mid').classList.add('lit'); },
  'priority-high'() { Sfx.play('confirm'); Props.priority.querySelector('.mid').classList.remove('lit'); Props.priority.querySelector('.hi').classList.add('lit'); Sfx.play('bell'); worldRespond(); },
  'dial-amber'() { Sfx.play('warning'); const m = $('.m1', Props.dial); m.style.transform = 'rotate(18deg)'; m.classList.add('amber'); ticking(true); tickReact('alert'); },
  'dial-red'() { Sfx.play('ominous'); const m = $('.m1', Props.dial); m.classList.remove('amber'); m.classList.add('red'); m.style.transform = 'rotate(-12deg)'; ticking(false); tickReact('concern'); stage.classList.add('alarm-pulse'); },
  'drifters-in'() { Sfx.play('giggles'); spawnDrifters(5); },
  refrain() { Sfx.play('voices');
    const words = ['later…', 'later…', 'not today', 'later…', 'tomorrow…', 'later…'];
    words.forEach((w, i) => setTimeout(() => { const d = Props.drifters?.[i % (Props.drifters.length || 1)]; if (!d) return; const el = document.createElement('div'); el.className = 'refrain'; el.textContent = w; Object.assign(el.style, { left: `${d.x + 40}px`, top: `${d.y}px` }); world.appendChild(el); Sfx.play('whisper'); setTimeout(() => el.remove(), 3200); }, i * 420));
  },
  'drifter-catch'() { if (Props.drifters.some((d) => d.caught)) return; const free = Props.drifters.find((d) => !d.caught); if (free) catchDrifter(free); },
  'drifter-choices'() {
    if (Props.choices) return;
    Props.choices = prop('choices avoid', ['Restore', 'Reschedule', 'Release'].map((c) => `<button>${c}</button>`).join(''));
    Props.choices.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      if (Props.choices.dataset.picked) return;
      Props.choices.dataset.picked = b.textContent; b.classList.add('pick');
      cues['drifter-release'](); // the Drifter lets go of its promise and leaves, whichever choice you made
      // if the story is waiting at the decision, carry on to Tick's line
      const rb = SCENES[state.scene].beats.findIndex((x) => x.cue === 'drifter-release');
      if (rb >= 0 && state.beat === rb) { caption.classList.remove('in', 'wait'); stopVoice(); const tok = ++state.token; setTimeout(() => playBeat(rb + 1, tok), 1400); }
    }));
    show(Props.choices);
  },
  'drifter-release'() {
    const d = Props.drifters.find((x) => x.caught && !x.gone); if (!d) return; d.gone = true; d.show('04');
    const r = d.el.getBoundingClientRect(); World.burst(r.left + r.width / 2, r.top + r.height / 2, '230,200,140', 70, 4);
    setTimeout(() => { d.el.style.transition = 'transform 2.2s ease-in, opacity 2s'; d.el.style.transform = `translate(${innerWidth + 200}px, -200px) rotate(30deg)`; d.el.style.opacity = '0'; }, 700);
    Props.choices?.classList.remove('show'); Sfx.play('release'); tickReact('celebrate');
  },
  'candle-out'() {
    const c = Props.candle; if (!c || c.classList.contains('out')) return; c.classList.add('out'); Sfx.play('blow'); stopMic();
    const f = $('.wick', c).getBoundingClientRect(); setTimeout(() => World.smoke(f.left + 1, f.top), 500);
    stage.classList.add('dim'); const msg = Props.mic && $('.msg', Props.mic); if (msg) msg.textContent = 'The flame is out.';
    // continue the story from the line after the candle, whether we were waiting there or not yet
    if (state.beat <= candleBeat()) { stopVoice(); caption.classList.remove('in'); const tok = ++state.token; setTimeout(() => playBeat(candleBeat() + 1, tok), 1400); }
  },
  history() {
    const ev = ['Task created', 'Deadline changed', 'Commitment postponed', 'Task completed', 'Resource recorded', 'Contract released'];
    const R = Math.min(innerWidth, innerHeight) * .33;
    Props.events = prop('events', ev.map((e, i) => { const a = i / ev.length * Math.PI * 2 - Math.PI / 2; return `<span style="left:${Math.cos(a) * R * 1.15}px;top:${Math.sin(a) * R * .9}px">${e}</span>`; }).join('') +
      ['Projection · rent paid', 'Projection · map due'].map((e, i) => `<span class="proj" style="left:${(i ? 1 : -1) * R * .55}px;top:${R * 1.05}px">${e}</span>`).join(''));
    // threads of light run from the present (the core) out to each record and projection
    const pts = [...ev.map((_, i) => { const a = i / ev.length * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * R * 1.15, Math.sin(a) * R * .9, 0]; }), [-R * .55, R * 1.05, 1], [R * .55, R * 1.05, 1]];
    Props.events.insertAdjacentHTML('afterbegin', `<svg class="threads" width="2" height="2" style="overflow:visible">${pts.map(([x, y, pj], i) => `<line data-i="${i}" class="${pj ? 'pj' : ''}" x1="0" y1="0" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}"/>`).join('')}</svg>`);
    Props.events.querySelectorAll('span:not(.proj)').forEach((s, i) => setTimeout(() => { s.classList.add('on'); Props.events?.querySelector(`line[data-i="${i}"]`)?.classList.add('on'); Sfx.play('tick'); }, 400 + i * 650));
  },
  'astro-back'() { Sfx.play('rewind'); Props.astro.classList.add('back'); Props.events?.querySelectorAll('span:not(.proj)').forEach((s, i) => i > 2 && s.classList.add('past')); Sfx.play('whoosh'); },
  'astro-now'() { Props.astro.classList.remove('back'); Props.astro.classList.add('now'); Props.events?.querySelectorAll('.past').forEach((s) => s.classList.remove('past')); Sfx.play('bell'); },
  'astro-future'() { Sfx.play('forward'); Props.astro.classList.add('future'); Props.events?.querySelectorAll('.proj, line.pj').forEach((s) => s.classList.add('on')); },
  descend() { stage.classList.add('descend'); show(Props.chain); Sfx.play('descend'); setTimeout(() => stage.classList.remove('descend'), 9500); },
  'treasury-open'() { Sfx.play('ledger'); show(Props.treasury, 50); },
  'treasury-entry'() { Sfx.play('coins');
    const p = Props.treasury; writeRow(p, `<span>＋ Map sold · Dec 3</span><span>₲ 320</span>`);
    const bal = $('.bal', p); let v = 1240; const t = setInterval(() => { v += 8; bal.textContent = `₲ ${v.toLocaleString()}`; if (v >= 1560) clearInterval(t); }, 25);
    const r = p.getBoundingClientRect(); World.burst(r.left + r.width / 2, r.top + 30, '243,207,122', 60, 4);
  },
  'budget-ring'() { Sfx.play('boundary'); show(Props.budget, 50); },
  'budget-fill'() { Sfx.play('shimmer');
    const arc = $('.arc', Props.budget), C = 2 * Math.PI * 150; arc.style.strokeDashoffset = C * (1 - .72);
    const pct = $('.pct', Props.budget); let v = 0; const t = setInterval(() => { v++; pct.textContent = `${v}%`; if (v >= 72) clearInterval(t); }, 50);
  },
  'contract-glow'() { show(Props.contracts); Props.contracts.children[2].classList.add('glow'); Sfx.play('contract'); },
  'contract-lift'() { Sfx.play('rustle'); show(Props.contracts); const c = Props.contracts.children[2]; c.classList.add('glow', 'lift'); },
  'contract-dissolve'() {
    const c = Props.contracts.children[2]; const r = c.querySelector('.sheet').getBoundingClientRect();
    setTimeout(() => actor('morvex')?.dropCoins(), 1400); // his orbiting coins fall: one fewer renewal
    setTimeout(() => { c.classList.add('gone'); for (let i = 0; i < 4; i++) setTimeout(() => World.burst(r.left + rand(0, r.width), r.top + rand(0, r.height), '243,207,122', 60, 5), i * 160); }, 900);
  },
  thread() { Sfx.play('thread'); const R = Props.realms; if (!R) return; R.querySelectorAll('.portal').forEach((p, i) => setTimeout(() => p.classList.add('show'), i * 500)); setTimeout(() => R.querySelector('.thread').classList.add('show'), 1600); },
  'choice-show'() { show(Props.choice); },
  'choice-protect'() { Sfx.play('shield'); $('.keep .seal', Props.choice).classList.add('stamp'); const r = $('.keep', Props.choice).getBoundingClientRect(); World.burst(r.right - 30, r.bottom, '243,207,122', 70, 4); },
  'choice-release'() { Sfx.play('released'); const d = $('.drop', Props.choice); const r = d.getBoundingClientRect(); d.classList.add('released'); World.burst(r.left + r.width / 2, r.top + r.height / 2, '220,200,255', 90, 4); },
  'null-fade'() { Sfx.play('nullout', .9); actor('null')?.recede(); World.sink(null); stage.classList.remove('null-near'); },
  'clock-forward'() { Sfx.play('timeforward');
    if (!Props.clock) { builders.clock(); show(Props.clock, 50); }
    Props.clock.classList.add('forward'); Props.clock.classList.remove('fractured');
    Sfx.play('bell');
  },
};
// Tick changes perch now and then, flying over the scene between spots that are free.
function tickWander(tok) {
  setTimeout(() => {
    if (tok !== state.token || state.reduce) return;
    const t = actor('tick'); if (!t) return;
    const W = innerWidth, H = innerHeight, cur = t.bodyRect(), h = cur.height;
    const spots = [[.34, .06], [.66, .06], [.5, .04], [.82, .5], [.18, .5]].map(([x, y]) => [x * W, y * H])
      .filter(([x, y]) => Math.abs(x - (cur.left + cur.width / 2)) > W * .15)
      .filter(([x, y]) => { const r = { left: x - h / 2, right: x + h / 2, top: y, bottom: y + h };
        return ![...state.actors.filter((a) => a !== t).map((a) => a.bodyRect()), ...[...document.querySelectorAll('.bubble.in, .avoid.show')].map((e) => e.getBoundingClientRect())]
          .some((o) => Math.min(r.right, o.right) > Math.max(r.left, o.left) && Math.min(r.bottom, o.bottom) > Math.max(r.top, o.top)); });
    if (spots.length) { const [x, y] = pick(spots); if (t.flyTo(x, y)) { Sfx.play('flap', .8); setTimeout(() => Sfx.play('land', .7), 4200); } }
    tickWander(tok);
  }, rand(14000, 24000));
}
const candleBeat = () => SCENES[state.scene].beats.findIndex((b) => b.cue === 'candle-out');
// When Aevaryn speaks, the mechanism answers: a light passes over the scene.
function worldRespond() { stage.classList.remove('respond'); void stage.offsetWidth; stage.classList.add('respond'); }

/* ═══════════════ drifters: wraiths of postponed tasks */
const TASKS = ['Call the bank', 'Fix the gate', 'Reply to Ilsa', 'Return the scrolls', 'Mend the cloak', 'Water the ferns'];
function spawnDrifters(n) {
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div'); el.className = 'drifter clickable'; el.tabIndex = 0; el.setAttribute('role', 'button');
    const task = TASKS[i % TASKS.length]; el.setAttribute('aria-label', `Drifter carrying: ${task}`);
    el.innerHTML = `<img class="a" src="assets/motion/drifter/05.webp" alt=""><img class="b" src="assets/motion/drifter/01.webp" alt=""><span class="tag">${task}</span>`;
    world.appendChild(el);
    const fromLeft = i % 2 === 0;
    const d = { el, task, x: fromLeft ? -120 : innerWidth + 40, y: rand(.12, .5) * innerHeight, vx: 0, vy: 0, tx: rand(.25, .75) * innerWidth, ty: rand(.12, .5) * innerHeight,
      caught: false, flee: 0, wait: rand(0, 60), size: rand(.8, 1.15), front: 'b', cur: '01', t: 0, peek: i === n - 1 };
    d.show = (f) => { if (d.cur === f) return; const [A, B] = [el.querySelector('.a'), el.querySelector('.b')]; const back = d.front === 'a' ? B : A, frontEl = d.front === 'a' ? A : B; back.src = `assets/motion/drifter/${f}.webp`; back.style.opacity = 1; frontEl.style.opacity = 0; d.front = d.front === 'a' ? 'b' : 'a'; d.cur = f; };
    el.addEventListener('click', () => catchDrifter(d));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); catchDrifter(d); } });
    Props.drifters.push(d);
  }
  const ptr = { x: -999, y: -999 };
  const onMove = (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }; addEventListener('pointermove', onMove); Props.offMove = () => removeEventListener('pointermove', onMove);
  let frame = 0;
  const move = () => {
    if (!Props.drifters) return; frame++;
    for (const d of Props.drifters) {
      if (d.caught) continue;
      d.t++;
      if (!state.reduce) {
        if (--d.wait < 0) { // choose a new spot: wander, hide at an edge (peek) or gather up in the rafters
          const r = Math.random();
          if (r < .2) { d.tx = Math.random() < .5 ? -30 : innerWidth - 70; d.ty = rand(.2, .6) * innerHeight; d.wait = rand(200, 320); }
          else if (r < .45) { d.tx = rand(.2, .8) * innerWidth; d.ty = rand(.03, .14) * innerHeight; d.wait = rand(160, 260); }
          else { d.tx = rand(.12, .85) * innerWidth; d.ty = rand(.14, .6) * innerHeight; d.wait = rand(90, 200); }
        }
        const dist = Math.hypot(ptr.x - (d.x + 50), ptr.y - (d.y + 50));
        if (dist < 150) { if (d.flee <= 0 && Math.random() < .5) Sfx.play('squeak', .6); d.flee = 40; const a = Math.atan2(d.y + 50 - ptr.y, d.x + 50 - ptr.x); d.vx += Math.cos(a) * 1.2; d.vy += Math.sin(a) * 1.2; d.show('02'); }
        if (d.lock) { const s = (d.w ||= d.el.offsetWidth) * d.size / 2; d.vx = d.vx * .7 + (d.hx - s - d.x) * .004; d.vy = d.vy * .7 + (d.hy - s - d.y) * .004; d.flee = 0; }
        d.vx += (d.tx - d.x) * .0009 + Math.sin(d.t * .03 + d.size * 9) * .02; d.vy += (d.ty - d.y) * .0009 + Math.cos(d.t * .025) * .02;
        d.vx *= .95; d.vy *= .95; d.x += d.vx; d.y += d.vy;
        d.x = Math.max(-60, Math.min(innerWidth - 40, d.x)); d.y = Math.max(-10, Math.min(innerHeight * .66, d.y));
        if (d.flee-- <= 0 && d.t % 140 === 0) d.show(pick(['01', '06', '01']));
        if (frame % 6 === 0) World.trail(d.x + 50 * d.size + rand(-10, 10), d.y + 80 * d.size, '230,200,140');
      }
      const tilt = Math.max(-14, Math.min(14, d.vx * 6));
      d.el.style.transform = `translate(${d.x}px, ${d.y}px) scale(${d.size}) rotate(${tilt}deg) scaleX(${d.vx < -.05 ? -1 : 1})`;
    }
    Props.driftRAF = requestAnimationFrame(move);
  };
  move();
}
function catchDrifter(d) {
  if (d.caught) return; d.caught = true; d.el.classList.add('caught'); d.show('03'); Sfx.play('caught');
  d.el.style.transition = 'transform 1.4s cubic-bezier(.2,.7,.2,1)'; d.el.style.transform = `translate(${innerWidth / 2 - 70}px, ${innerHeight * .3}px) scale(1.5)`;
  const r = d.el.getBoundingClientRect(); World.burst(r.left + 50, r.top + 50, '230,200,140', 40, 3);
  setTimeout(() => { d.show('06'); cues['drifter-choices'](); }, 1300);
  // caught by hand or click while the story waits at the catch moment: carry on
  const cb = SCENES[state.scene].beats.findIndex((b) => b.cue === 'drifter-catch');
  if (cb >= 0 && state.beat === cb) { caption.classList.remove('in'); stopVoice(); const tok = ++state.token; setTimeout(() => playBeat(cb + 1, tok), 1200); }
}

/* ═══════════════ candle: living flame + sensitive breath detection (all local, nothing recorded) */
function flameLife() {
  const c = Props.candle; if (!c) return;
  let t = 0;
  const step = () => {
    if (!Props.candle || Props.candle !== c) return; t += .06;
    const n = Math.sin(t * 2.1) * .5 + Math.sin(t * 3.7 + 1) * .3 + Math.sin(t * 7.3) * .2; // organic noise
    const lean = (Props.lean || 0) * 1; // live breath pushes the flame
    c.style.setProperty('--fl', (1 + n * .06 - lean * .25).toFixed(3));
    c.style.setProperty('--sk', `${(n * 4 + lean * 28).toFixed(2)}deg`);
    c.style.setProperty('--gl', (0.85 + n * .15 - lean * .4).toFixed(3));
    Props.flameRAF = requestAnimationFrame(step);
  };
  step();
}
let mic = null;
function stopMic() { if (mic) { mic.stream.getTracks().forEach((t) => t.stop()); cancelAnimationFrame(mic.raf); mic = null; } if (Props) Props.lean = 0; }
async function listenForBreath() {
  const box = Props.mic, meter = $('.meter i', box), mark = $('.meter b', box), msg = $('.msg', box), btn = $('button', box);
  stopMic();
  try {
    Sfx.init();
    // Browser noise suppression removes breath sounds, so it is switched off here.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = Sfx.ctx; await ctx.resume();
    const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .2; src.connect(an);
    const td = new Float32Array(an.fftSize), fq = new Uint8Array(an.frequencyBinCount), bin = ctx.sampleRate / an.fftSize;
    const lowTop = Math.floor(1200 / bin);
    mic = { stream, raf: 0 };
    btn.textContent = 'Listening…'; msg.textContent = 'Stay quiet for a moment…';
    let floorR = 0, floorL = 0, n = 0, hot = 0; const t0 = performance.now();
    const poll = () => {
      if (!mic) return;
      an.getFloatTimeDomainData(td); an.getByteFrequencyData(fq);
      let s = 0; for (const v of td) s += v * v; const rms = Math.sqrt(s / td.length);
      let low = 0; for (let i = 1; i < lowTop; i++) low += fq[i]; low /= (lowTop - 1) * 255;
      const el = performance.now() - t0;
      if (el < 700) { floorR += rms; floorL += low; n++; meter.style.width = `${Math.min(100, rms * 900)}%`; mic.raf = requestAnimationFrame(poll); return; }
      if (n) { floorR /= n; floorL /= n; n = 0; msg.textContent = 'Now blow gently on the flame.'; }
      // sensitivity 10 = a soft breath is enough, 1 = a strong blow
      const k = (11 - state.micSens) / 10;
      const thrR = floorR * (1.6 + k * 2.4) + .002 + k * .02, thrL = floorL + .04 + k * .16;
      const lvl = Math.max(rms / thrR, low / thrL);
      meter.style.width = `${Math.min(100, lvl * 55)}%`; mark.style.left = '55%';
      Props.lean = Math.max(0, Math.min(1, (lvl - .5) / .8));
      hot = lvl >= 1 ? hot + 1 : Math.max(0, hot - 1);
      if (hot >= 4) { msg.textContent = 'Breath heard.'; cues['candle-out'](); return; }
      if (el > 30000) {
        Sfx.play('reject', .7); stopMic(); btn.textContent = '🎤 Try again'; msg.textContent = 'No breath heard. Raise sensitivity or click the flame.'; tickReact('confused');
        const v = scene().beats.find((b) => b.variant === 'no-breath'); if (v) typeText(bubbleFor(v), v.text, state.token);
        return;
      }
      mic.raf = requestAnimationFrame(poll);
    };
    poll();
  } catch { btn.textContent = '🎤 Try again'; msg.textContent = 'Microphone not available. Click the flame.'; }
}

/* ═══════════════ cast + bubbles */
function renderCast(scene) {
  state.actors.forEach((a) => a.destroy()); state.actors = []; castEl.innerHTML = '';
  scene.cast.forEach(({ who, pos }, i) => {
    const a = new Actor(who, pos, castEl); a.el.style.setProperty('--glow', CAST[who].color);
    if (who === 'tick') { a.onFx = (k, r, n) => { if (k === 'feathers') dropFeathers(r, n); if (k === 'chirp') Sfx.play('chirp', .55); }; setTimeout(() => Sfx.play('flap', .7), 500 + i * 350); setTimeout(() => Sfx.play('land', .6), 2700 + i * 350); }
    state.actors.push(a);
    if (who === 'null' && pos !== 'far') return; // The Null waits for its cue
    a.enter(400 + i * 350);
  });
}
// Tick sheds a few dark feathers when he takes off and lands
function dropFeathers(r, n = 6) {
  if (state.reduce || !r) return;
  for (let i = 0; i < n; i++) setTimeout(() => {
    const f = document.createElement('div'); f.className = 'feather';
    f.innerHTML = `<svg viewBox="0 0 30 90"><defs><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="#0d0c10"/><stop offset=".45" stop-color="#2b2723"/><stop offset=".55" stop-color="#3a332a"/><stop offset="1" stop-color="#0b0a0d"/></linearGradient></defs>
      <path d="M15 2 C6 14 5 40 9 62 C11 72 13 80 14 88 L16 88 C17 78 20 70 22 60 C25 40 24 16 15 2Z" fill="url(#fg)" stroke="#8a5a2b" stroke-width=".8"/><path d="M9 30 L5 34 M21 46 L25 50" stroke="#0b0a0d" stroke-width="1.4"/>
      ${Array.from({ length: 9 }, (_, k) => { const y = 14 + k * 7.5; return `<path d="M15 ${y} Q${7 - k * .2} ${y + 3} ${5 + k * .3} ${y + 7}" stroke="#5a4632" stroke-width=".55" fill="none"/><path d="M15 ${y} Q${23 + k * .2} ${y + 3} ${25 - k * .3} ${y + 7}" stroke="#5a4632" stroke-width=".55" fill="none"/>`; }).join('')}
      <path d="M15 6 V88" stroke="#b07a3c" stroke-width="1.1"/></svg>`;
    castEl.appendChild(f);
    const x0 = r.left + r.width * rand(.2, .8), y0 = r.top + r.height * rand(.25, .55);
    FEATHERS.push({ el: f, x0, y0, x: x0, y: y0, t: 0, s: rand(.75, 1.15),
      // shed: a small pop off the wing before the air takes over
      px: rand(-90, 90), py: rand(-70, -20),
      amp: rand(38, 70), w: rand(2.2, 3.2), ph: rand(0, Math.PI * 2), drift: rand(-14, 14), fall: rand(80, 120), tilt: rand(70, 95) * (Math.random() < .5 ? -1 : 1), life: rand(5.5, 7.5) });
    if (!featherRAF) featherRAF = requestAnimationFrame(featherStep);
  }, i * rand(90, 220));
}
// Falling-feather motion: it swings like a pendulum. At the bottom of each swing it glides sideways
// and barely sinks; at the ends it slows, tips over and drops. It tilts into the swing and flutters in depth.
const FEATHERS = []; let featherRAF = 0, featherLast = 0;
function featherStep(now) {
  const dt = Math.min(.05, (now - (featherLast || now)) / 1000); featherLast = now;
  for (let i = FEATHERS.length - 1; i >= 0; i--) {
    const f = FEATHERS[i]; f.t += dt;
    const pop = Math.exp(-f.t * 3.2);                      // the shed impulse fades in the first half second
    const a = f.ph + f.t * f.w, sw = Math.sin(a), cw = Math.cos(a);
    const ease = Math.min(1, f.t * 1.4);                    // swing grows as it settles into the air
    const x = f.x0 + f.px * (1 - pop) + sw * f.amp * ease + f.drift * f.t;
    const sink = f.fall * (.35 + .65 * sw * sw);             // drops faster at the ends of the swing
    f.y += (sink * ease + f.py * pop * 2.2) * dt;
    const rot = f.tilt + cw * 34 * ease + Math.sin(f.t * 9 + f.ph) * 4;   // tilts into the swing, tiny flutter
    const flip = .35 + .65 * Math.abs(Math.cos(f.t * 1.7 + f.ph));       // turning in depth
    const op = Math.min(1, f.t * 5) * Math.min(1, (f.life - f.t) / 1.2);
    f.el.style.transform = `translate(${x}px, ${f.y}px) rotate(${rot}deg) scale(${f.s}) scaleX(${flip.toFixed(3)})`;
    f.el.style.opacity = Math.max(0, op).toFixed(3);
    if (f.t > f.life || f.y > innerHeight + 60 || !f.el.isConnected) { f.el.remove(); FEATHERS.splice(i, 1); }
  }
  featherRAF = FEATHERS.length ? requestAnimationFrame(featherStep) : 0;
}
// While a character speaks, their world answers: runes rise from Nyxara's book, stardust falls from Aevaryn.
setInterval(() => {
  if (!state.started || state.reduce || document.hidden) return;
  for (const a of state.actors) {
    if (!a.speaking || !a.el.classList.contains('in')) continue;
    const r = a.bodyRect();
    if (a.who === 'nyxara') World.mote(r.left + r.width * .78, r.top + r.height * .46, Math.random() < .5 ? '255,214,120' : '220,180,255', -1, Math.random() < .45 ? 'rune' : null);
    if (a.who === 'aevaryn') World.mote(r.left + r.width * rand(.15, .85), r.top + r.height * rand(0, .35), '235,242,255', 1, Math.random() < .5 ? 'star' : null);
  }
}, 90);
function haloPulse(a) { const h = a?.el.querySelector('.halo'); if (!h) return; const p = document.createElement('i'); p.className = 'pulse'; h.appendChild(p); setTimeout(() => p.remove(), 2600); }

// Aevaryn's voice from afar: the clock-sigil of the Turning answers in the sky.
function voiceSigil(on) {
  let v = $('#voiceSigil');
  if (on && !v) { v = document.createElement('div'); v.id = 'voiceSigil'; v.innerHTML = clockSVG(); world.appendChild(v); requestAnimationFrame(() => v.classList.add('show')); }
  if (v) v.classList.toggle('speaking', on);
}
function bubbleFor(beat) {
  const c = CAST[beat.who]; const sp = actor(beat.who);
  state.actors.forEach((a) => a.setSpeaking(a === sp));
  if (beat.who === 'aevaryn') { worldRespond(); haloPulse(sp); if (Props.vision) Props.vision.classList.add('speaking'); else voiceSigil(!sp); } else { voiceSigil(false); Props.vision?.classList.remove('speaking'); }
  if (sp && beat.who === 'null' && sp.mood !== 'present') sp.rise();
  bubbles.querySelectorAll('.bubble').forEach((b) => b.remove()); // old line goes at once, so two texts never overlap
  const b = document.createElement('div'); b.className = 'bubble'; b.style.setProperty('--c', c.color);
  if (beat.who === 'null') b.classList.add('null');
  const far = !sp || beat.distant || sp.pos === 'far';
  if (far) b.classList.add('distant');
  b.innerHTML = `<div class="who"><b>${c.name}</b><small>${c.title}</small></div>${beat.state ? `<span class="state">${beat.state}</span>` : ''}${beat.tags ? `<div class="tags">${beat.tags}</div>` : ''}<p></p>`;
  const p = $('p', b); p.textContent = beat.text; // measure with full text, then type it in
  b.style.visibility = 'hidden'; bubbles.appendChild(b);
  const others = state.actors.filter((a) => a !== sp && a.el.classList.contains('in') && !a.el.classList.contains('gone'));
  placeBubble(b, far ? null : sp, others, [...world.querySelectorAll('.avoid.show, .avoid.in, #voiceSigil')]);
  b.style.minHeight = `${b.offsetHeight}px`; p.textContent = '';
  b.style.visibility = ''; requestAnimationFrame(() => b.classList.add('in'));
  return p;
}
// One letter at a time, with short pauses after commas and dots. state.typing lets Next finish the line first.
function typeText(el, text, token, perChar) {
  if (state.reduce) { el.textContent = text; state.typing = null; return; }
  const t = state.typing = { el, text, token, done: false, finish() { this.done = true; el.textContent = text; } };
  let i = 0;
  const step = () => {
    if (t.done || token !== state.token || !el.isConnected) return;
    i++; el.textContent = text.slice(0, i);
    if (i < text.length) setTimeout(step, perChar || (/[,.…!?—]/.test(text[i - 1]) ? 140 : 30)); else t.done = true;
  };
  step();
}
// Type a line in step with its voice clip. audio/timing.json says when the clip is really speaking;
// the letters appear only while the voice speaks, sentence by sentence, so the text never runs ahead.
function voiceType(el, text, token, audio, id) {
  if (state.reduce) { el.textContent = text; state.typing = null; return; }
  let timer = null;
  const t = state.typing = { el, text, token, done: false, finish() { this.done = true; clearInterval(timer); el.textContent = text; } };
  el.textContent = '';
  // sentences end at . … ! ? followed by a space (or the end of the line)
  const ends = []; for (let i = 0; i < text.length; i++) if (/[.…!?]/.test(text[i]) && (text[i + 1] === ' ' || i === text.length - 1)) ends.push(i + 1);
  if (ends.at(-1) !== text.length) ends.push(text.length);
  const plan = () => { // the play time (s) at which each letter appears
    const d = audio.duration; let segs = state.voiceTiming?.[id];
    if (!segs?.length) segs = [[.15, Math.max(.4, d - .25)]];
    const at = new Array(text.length);
    // Each pause in the voice is matched to a punctuation mark in the text (. … ! ? , ; : —), so the text
    // stops exactly where the voice stops. Pick the marks whose place in the text best matches each pause's
    // place in the speech; if there are more pauses than marks, the shortest pauses are treated as speech.
    const L = text.length;
    const cands = []; for (let i = 0; i < L - 1; i++) if (/[.…!?,;:—]/.test(text[i]) && /\s/.test(text[i + 1])) cands.push({ at: i + 1, strong: /[.…!?]/.test(text[i]) });
    segs = segs.map((s) => [...s]);
    while (segs.length - 1 > cands.length) { // merge the shortest gap
      let k = 0; for (let j = 1; j < segs.length - 1; j++) if (segs[j + 1][0] - segs[j][1] < segs[k + 1][0] - segs[k][1]) k = j;
      segs.splice(k, 2, [segs[k][0], segs[k + 1][1]]);
    }
    const m = segs.length - 1, n = cands.length;
    const total = segs.reduce((s, [x, y]) => s + (y - x), 0) || 1;
    const f = []; let acc = 0; for (let j = 0; j < m; j++) { acc += segs[j][1] - segs[j][0]; f.push(acc / total); }
    const cost = (j, c) => Math.abs(cands[c].at / L - f[j]) * 10 + (cands[c].strong ? 0 : .35);
    // dp[j][c]: best cost with gap j placed at mark c (marks in order)
    const dp = [], from = [];
    for (let j = 0; j < m; j++) { dp.push(new Array(n).fill(Infinity)); from.push(new Array(n).fill(-1)); for (let c = j; c < n; c++) {
      if (j === 0) { dp[0][c] = cost(0, c); continue; }
      let b = Infinity, bi = -1; for (let p = j - 1; p < c; p++) if (dp[j - 1][p] < b) { b = dp[j - 1][p]; bi = p; }
      dp[j][c] = b + cost(j, c); from[j][c] = bi;
    } }
    const cuts = [];
    if (m) { let c = 0; for (let x = 1; x < n; x++) if (dp[m - 1][x] < dp[m - 1][c]) c = x; for (let j = m - 1; j >= 0; j--) { cuts.unshift(cands[c].at); c = from[j][c]; } }
    const bounds = [0, ...cuts, L];
    for (let k = 0; k < segs.length; k++) { const [s0, s1] = segs[k], a = bounds[k], b = bounds[k + 1]; for (let i = a; i < b; i++) at[i] = s0 + ((i - a + 1) / Math.max(1, b - a)) * (s1 - s0); }
    for (let i = 0; i < L; i++) at[i] ??= segs.at(-1)[1];
    return at;
  };
  let at = null;
  timer = setInterval(() => {
    if (t.done) return clearInterval(timer);
    if (token !== state.token || !el.isConnected) { clearInterval(timer); return; }
    if (!isFinite(audio.duration) || audio.duration <= 0) return;
    at ||= plan();
    const now = audio.currentTime; let n = 0; while (n < at.length && at[n] <= now) n++;
    if (n !== el.textContent.length) el.textContent = text.slice(0, n);
    if (n >= text.length) { t.done = true; clearInterval(timer); }
  }, 40);
}
const typeTime = (text) => text.length * 30 + (text.match(/[,.…!?—]/g) || []).length * 110;

/* ═══════════════ playback */
const scene = () => SCENES[state.scene];
// without audio: time to type the line, plus time to read it once it is all there
function lineDuration(text) { return Math.max(2600, (state.reduce ? 0 : typeTime(text)) + 1400 + text.split(/\s+/).length * 230); }
function stopVoice() { clearTimeout(state.timer); if (state.audio) { state.audio.pause(); state.audio = null; } Bank.duck(false); }

async function playBeat(i, token) {
  const s = scene(); const b = s.beats[i];
  if (!b || token !== state.token) return;
  state.beat = i; updateHud();
  if (b.cue) {
    // the candle waits for a real breath or click before its success lines
    if (b.cue === 'candle-out' && Props.candle && !Props.candle.classList.contains('out')) { caption.textContent = 'Blow on the candle, or click the flame.'; caption.classList.add('in', 'wait'); return; }
    // with hand tracking on, the story waits for you to catch a Drifter yourself
    // the story always waits for you to catch a Drifter yourself: with your hand (camera on) or by clicking one
    if (b.cue === 'drifter-catch' && Props.drifters?.length && !Props.drifters.some((d) => d.caught)) { caption.textContent = Hand.on ? 'Reach out and pinch a Drifter to catch it.' : 'Click a Drifter to catch it.'; caption.classList.add('in', 'wait'); return; }
    // and then waits for your decision: Restore, Reschedule or Release
    if (b.cue === 'drifter-release' && Props.choices && !Props.choices.dataset.picked) { caption.textContent = 'Choose: Restore, Reschedule or Release.'; caption.classList.add('in', 'wait'); return; }
    cues[b.cue]?.(); return advanceSoon(b.cue.startsWith('null') || b.cue === 'fracture' ? 1400 : 700, token);
  }
  if (b.pause) { caption.classList.remove('in'); bubbles.querySelectorAll('.bubble').forEach((x) => x.remove()); state.actors.forEach((a) => a.setSpeaking(false)); state.timer = setTimeout(() => { if (token === state.token) next(); }, state.reduce ? 600 : b.pause); return; }
  if (b.sfx && !b.who) { Sfx.play(b.sfx); return advanceSoon(400, token); }
  if (b.dir) { caption.textContent = b.dir; caption.classList.remove('wait'); caption.classList.add('in'); return advanceSoon(Math.max(2600, b.dir.length * 45), token); }
  if (b.title) {
    $('h1', titleCard).textContent = b.title; $('p', titleCard).textContent = b.sub || ''; titleCard.classList.add('in');
    return advanceSoon(6500, token, () => titleCard.classList.remove('in'));
  }
  if (b.who) {
    caption.classList.remove('in');
    if (b.sfx) Sfx.play(b.sfx);
    const p = bubbleFor(b);
    $('#hudLine').textContent = b.id;
    const src = state.audioFiles.get(b.id);
    if (!src || state.muted) typeText(p, b.text, token);
    if (!src && b.who === 'drifter') Sfx.play('giggles', .7); // no recorded Drifter voice for this line: their giggles stand in
    const done = () => { if (token === state.token) state.actors.forEach((a) => a.setSpeaking(false)); };
    if (src && !state.muted) {
      const a = new Audio(src); a.volume = state.vol; state.audio = a; Bank.duck(true);
      if (params.has('debug')) { (window.__vlog ||= []).push({ id: b.id, t: +(performance.now() / 1000).toFixed(2) }); const rec = window.__vlog.at(-1); a.addEventListener('playing', () => { rec.play = +(performance.now() / 1000).toFixed(2); }); a.addEventListener('ended', () => { rec.end = +(performance.now() / 1000).toFixed(2); rec.dur = +a.duration.toFixed(2); }); a.addEventListener('pause', () => { if (!a.ended) rec.cut = +(performance.now() / 1000).toFixed(2); }); a.addEventListener('error', () => { rec.err = true; }); }
      // with a voice clip, the words appear at the speed of the voice
      // the words follow the voice's real play time (not a timer), so a busy frame never lets the voice run ahead
      voiceType(p, b.text, token, a, b.id);
      a.onended = () => { state.typing?.finish(); Bank.duck(false); done(); advanceSoon(500, token); };
      a.onerror = () => advanceSoon(lineDuration(b.text), token, done);
      a.play().catch((err) => {
        // a film that started without the title screen may not have sound yet: offer it, keep the words going
        if (err?.name === 'NotAllowedError') soundChip();
        advanceSoon(lineDuration(b.text), token, done);
      });
    } else advanceSoon(lineDuration(b.text), token, done);
  }
}
function advanceSoon(ms, token, after) {
  clearTimeout(state.timer);
  state.timer = setTimeout(() => { if (token !== state.token) return; after?.(); if (!state.auto) return; next(); }, ms);
}
function next() {
  if (state.transitioning) return; // a scene is changing; ignore the key so the curtain can't get stuck
  titleCard.classList.remove('in');
  const s = scene();
  // first press while a line is still typing: show the whole line and give time to read it
  const ty = state.typing;
  if (ty && !ty.done && ty.token === state.token && ty.el.isConnected) {
    ty.finish();
    if (!state.audio) advanceSoon(1400 + ty.text.split(/\s+/).length * 230, state.token, () => state.actors.forEach((a) => a.setSpeaking(false)));
    return;
  }
  // at a moment that waits for you (candle, catching a Drifter), Next does that action instead of skipping it
  const cur = s.beats[state.beat];
  if (cur?.cue === 'candle-out' && Props.candle && !Props.candle.classList.contains('out')) return cues['candle-out']();
  // the catch and the decision are yours: Next does not do them for you, it only reminds you
  if (cur?.cue === 'drifter-catch' && Props.drifters?.length && !Props.drifters.some((d) => d.caught)) { caption.classList.add('in', 'wait'); return; }
  if (cur?.cue === 'drifter-release' && Props.choices && !Props.choices.dataset.picked) { caption.classList.add('in', 'wait'); return; }
  stopVoice();
  const tok = ++state.token;
  let n = state.beat + 1; while (n < s.beats.length && s.beats[n].variant) n++; // variants play only on their state
  state.beat = n - 1;
  // ?stopline=<lineId> (app session): the film ends just before that line (or the cue right before it),
  // because from there the visitor does the real thing in the app, which then reacts. Goes to ?return.
  const stopAt = params.get('stopline');
  let stopIdx = stopAt ? s.beats.findIndex((b) => b.id === stopAt) : -1;
  if (stopIdx > 0 && s.beats[stopIdx - 1].cue) stopIdx -= 1;
  if (stopIdx >= 0 && n >= stopIdx) return rangeEnd();
  // ?only : play just this scene (used when the app shows one scene in an overlay), then tell the app
  if (n >= s.beats.length && params.has('only')) { window.parent?.postMessage({ type: 'entropy-story-done', scene: s.id }, location.origin); return; }
  if (n < s.beats.length) playBeat(n, tok);
  else if (state.scene + 1 <= LAST) {
    // ?pauseafter=<sceneId> (app session): after that scene the visitor clicks Enter to go on
    if (params.get('pauseafter') === s.id) return gateCard('The Myth of the Last Hour', 'ENTROPY', 'Time does not disappear. It is consumed.', 'Enter', () => goScene(state.scene + 1));
    goScene(state.scene + 1);
  }
  else rangeEnd();
}
function prev() {
  if (state.transitioning) return;
  stopVoice();
  // step back to the line before the current one
  let back = state.beat - 1; while (back >= 0 && !scene().beats[back].who) back--;
  if (back < 0) return state.scene > FIRST ? goScene(state.scene - 1) : (stopVoice(), playBeat(Math.max(0, state.beat), ++state.token));
  // same scene: replay that line in place (no black fade, no rebuild of the scene)
  caption.classList.remove('in'); titleCard.classList.remove('in');
  playBeat(back, ++state.token);
}

function clearScene() {
  world.innerHTML = ''; stage.querySelectorAll(':scope > .twoworlds').forEach((x) => x.remove()); bubbles.innerHTML = ''; caption.classList.remove('in'); titleCard.classList.remove('in');
  cancelAnimationFrame(Props.driftRAF); cancelAnimationFrame(Props.flameRAF); clearTimeout(Props.whisperT); clearInterval(Props.sparkT); Props.offMove?.(); stopMic(); Hand.stop();
  for (const k of Object.keys(Props)) delete Props[k];
  stage.classList.remove('dim', 'null-near', 'alarm-pulse', 'respond'); ticking(false); World.sink(null);
}
async function goScene(idx, startBeat = 0) {
  stopVoice(); const tok = ++state.token; state.transitioning = true;
  // moving forward by one scene plays that place's own transition; jumps and back-steps simply fade
  const kind = idx === state.scene + 1 && startBeat === 0 && state.started ? (TRANSITION[SCENES[idx].id] || 'fade') : 'fade';
  if (kind !== 'fade' && TRANSITION_SFX[kind]) Sfx.play(TRANSITION_SFX[kind]);
  const reveal = await coverScene(kind, curtain, state.reduce); if (tok !== state.token) return;
  state.scene = idx; state.beat = -1;
  const s = scene();
  clearScene(); if (s.id !== 's01') Sfx.stopRain();
  stage.dataset.mood = s.mood; stage.dataset.scene = s.id;
  // the hand tracker takes a few seconds to load: start it one scene early, so it is ready for the Drifters
  if (s.id === 's06') setTimeout(() => Hand.prewarm(), 2500);
  const bg = $('#bg'); bg.classList.remove('on');
  const realm = s.bg ? BG[s.bg].realm : (s.mood === 'dawn' ? 'dawn' : 'void');
  stage.dataset.realm = realm;
  if (s.bg) { const im = new Image(); im.src = BG[s.bg].src; await Promise.race([im.decode().catch(() => {}), sleep(1500)]); if (tok !== state.token) return;
    bg.style.backgroundImage = `url(${BG[s.bg].src})`; requestAnimationFrame(() => bg.classList.add('on')); }
  const nx = SCENES[idx + 1]; if (nx?.bg) { const im2 = new Image(); im2.src = BG[nx.bg].src; im2.decode?.().catch(() => {}); } // warm the next scene
  World.setRealm(realm, s.fx); prop('rings', ringsSVG());
  s.fx.forEach((f) => builders[f]?.());
  renderCast(s); Sfx.setAmbience(s.mood); updateHud(); renderMenu();
  state.transitioning = false;
  // candles shed tiny rising sparks
  const flames = [...world.querySelectorAll('.fc .fl, .candle .flame')];
  if (flames.length) Props.sparkT = setInterval(() => { for (const f of flames) if (Math.random() < .3 && !f.closest('.out')) { const r = f.getBoundingClientRect(); World.spark(r.left + r.width / 2, r.top + 2); } }, 200);
  state.revealing = true; reveal().finally(() => { state.revealing = false; });
  if (GHOST_MOMENTS[s.id]) setTimeout(() => { if (tok === state.token) ghostPeek(); }, GHOST_MOMENTS[s.id]);
  if (s.cast.some((c) => c.who === 'tick')) tickWander(tok);
  if (startBeat > 0) {
    for (let i = 0; i < startBeat; i++) { const b = s.beats[i]; if (b.cue && b.cue !== 'candle-out') cues[b.cue]?.(); }
    playBeat(startBeat, tok); return;
  }
  $('small', sceneCard).textContent = s.act; $('h2', sceneCard).textContent = s.title; sceneCard.classList.add('in'); if (!VOICE_ONLY) Bank.sting(s.id);
  await sleep(2600); sceneCard.classList.remove('in'); await sleep(600);
  if (tok === state.token) playBeat(0, tok);
}

function actEnd() {
  const A = ACT || ACTS.find((a) => a.from <= LAST && a.to >= LAST);
  window.parent?.postMessage({ type: 'entropy-act-done', act: A.key }, location.origin);
  const nx = ACTS[ACTS.indexOf(A) + 1];
  const keep = params.has('present') ? '&present' : '';
  let card = $('#actEnd'); if (!card) { card = document.createElement('section'); card.id = 'actEnd'; stage.appendChild(card); }
  card.innerHTML = `<small>${A.name} · ${A.title}</small><h2>The act is complete</h2>
    ${nx ? `<p>Next: ${nx.name} · ${nx.title}</p>` : ''}
    <div class="ae-btns">${nx ? `<a href="?act=${nx.key}${keep}">Continue to ${nx.name}</a>` : ''}<a href="?act=${A.key}${keep}">Watch again</a><a href="acts.html">All acts</a></div>`;
  requestAnimationFrame(() => card.classList.add('in')); Sfx.play('bell');
}
function outro() {
  const k = $('#intro'); k.classList.add('outro'); k.classList.remove('gone');
  $('.kw-pre', k).textContent = 'Thank you, traveller'; $('.kw-title', k).innerHTML = 'KIROWEEN <span>2026</span>';
  $('.kw-sub', k).textContent = 'Built with Kiro · ENTROPY — The Myth of the Last Hour'; $('#enter').textContent = 'Watch again';
  $('.kw-note', k).textContent = 'The next hour belongs to you.';
  k.querySelectorAll('.kw-pre,.kw-title,.kw-sub,.kw-enter,.kw-note').forEach((e) => { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; });
  kiroweenSky(k); state.started = false;
}

/* ═══════════════ HUD, menu, controls */
function updateHud() { const s = scene(); $('#hudAct').textContent = s.act; $('#hudScene').textContent = `${s.id.slice(1)} · ${s.title}`; }
function renderMenu() { $('#menuList').innerHTML = SCENES.map((s, i) => (i < FIRST || i > LAST) ? '' : `<li data-i="${i}" class="${i === state.scene ? 'cur' : ''}"><small>${s.act}</small>${s.title}</li>`).join(''); }
$('#menuList').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) { $('#menu').hidden = true; goScene(+li.dataset.i); } });
function syncButtons() {
  $('#btnAuto').textContent = state.auto ? '⏸' : '⏵'; $('#btnMute').textContent = state.muted ? '🔇' : '🔊';
  $('#btnSubs').classList.toggle('on', state.subs); $('#btnTags').classList.toggle('on', state.tags); $('#btnMotion').classList.toggle('on', state.reduce);
  document.body.classList.toggle('no-subs', !state.subs); document.body.classList.toggle('show-tags', state.tags); document.body.classList.toggle('reduce', state.reduce);
  World.reduce = state.reduce; $('#vol').value = state.vol; Sfx.level(); if (state.audio) state.audio.volume = state.muted ? 0 : state.vol; save();
}
const actions = {
  next, prev,
  nextScene: () => state.scene + 1 <= LAST ? goScene(state.scene + 1) : rangeEnd(),
  prevScene: () => goScene(Math.max(FIRST, state.scene - 1)),
  auto: () => { state.auto = !state.auto; syncButtons(); if (state.auto) next(); },
  mute: () => { state.muted = !state.muted; syncButtons(); },
  subs: () => { state.subs = !state.subs; syncButtons(); },
  tags: () => { state.tags = !state.tags; syncButtons(); },
  motion: () => { state.reduce = !state.reduce; syncButtons(); },
  menu: () => { $('#menu').hidden = !$('#menu').hidden; },
};
$('#controls').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { actions[b.dataset.act]?.(); b.blur(); } });
$('#vol').addEventListener('input', (e) => { state.vol = +e.target.value; state.muted = false; syncButtons(); });
// control bar: hidden; slides up only when the pointer is near the bottom edge (never in ?present)
addEventListener('pointermove', (e) => document.body.classList.toggle('show-controls', e.clientY > innerHeight - 90 && !params.has('present')));
// tap or click on the scene moves the story on (phones have no keyboard)
stage.addEventListener('click', (e) => {
  if (!state.started || e.target.closest('button, input, label, a, .drifter, .flame, .mic, .choices, #menu, #controls, #intro, .clickable')) return;
  next();
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return;
  if (!state.started) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(); } return; }
  if (e.target.closest?.('.drifter') && (e.key === ' ' || e.key === 'Enter')) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'arrowright') { e.preventDefault(); e.shiftKey ? actions.nextScene() : next(); }
  else if (k === 'arrowleft') { e.shiftKey ? actions.prevScene() : prev(); }
  else if (k === 'a') actions.auto(); else if (k === 'm') actions.mute(); else if (k === 'c') actions.subs();
  else if (k === 'b') { const on = Bank.toggleBed(); caption.textContent = on ? 'Background sound on' : 'Background sound off'; caption.classList.add('in'); setTimeout(() => caption.classList.remove('in'), 1400); }
  else if (k === 't') actions.tags(); else if (k === 'r') actions.motion(); else if (k === 's') actions.menu();
  else if (k === 'escape') $('#menu').hidden = true;
});

function audioHint() { const n = $('#intro .kw-note'); if (n && !$('#intro').classList.contains('outro')) n.textContent = state.audioFiles.size ? 'Sound on for the full spell · press Space to begin' : 'Voices coming soon · press Space to begin'; }
function start() {
  if (state.started) return; state.started = true;
  Sfx.init(); Sfx.ctx?.resume(); syncButtons();
  $('#intro').classList.add('gone');
  const sc = Math.max(0, SCENES.findIndex((s) => s.id === params.get('scene')));
  goScene(params.get('scene') ? sc : FIRST);
}
$('#enter').addEventListener('click', start);
if (ACT) { $('.kw-sub').textContent = `ENTROPY · ${ACT.name} — ${ACT.title}`; document.title = `ENTROPY — ${ACT.name}: ${ACT.title}`; }

if (params.has('debug')) window.__e = { state, cues, actor, next, goScene, Hand }; // test hook only

setInterval(() => {
  if (!state.started || state.transitioning || state.revealing) return;
  if (!curtain.classList.contains('open')) curtain.classList.add('open');
  if (document.querySelector('#trans.on')) clearTransition(); // never leave a transition covering the scene
}, 1500);

/* boot */
World.init($('#fx'), [[$('#bg'), 10], [world, 18], [castEl, 6]], $('#fx2'));
World.setRealm('void'); kiroweenSky($('#intro')); syncButtons(); renderMenu(); updateHud(); ghostLoop(); audioHint(); loadAudioList().then(audioHint);
curtain.classList.add('open');
// ?autostart skips the intro click (used for screenshots); ?beat=N jumps to a line
// The Kiroween welcome screen belongs to the very beginning only (the Prologue, or the full show).
// A film opened from the app for a later scene starts straight away, with no welcome screen.
// Owner 2026-12-04: the welcome screen stays for the Prologue and the whole story only.
const LATER_SCENE = !!params.get('scene') && params.get('scene') !== 's01';
if (params.has('autostart') || LATER_SCENE) {
  state.started = true; Sfx.init(); syncButtons(); $('#intro').classList.add('gone');
  const found = SCENES.findIndex((s) => s.id === params.get('scene')); goScene(found >= 0 ? found : FIRST, +(params.get('beat') || 0));
  if (LATER_SCENE) soundGate(); // films from the app carry ?autostart too; they still need sound unlocked
}
// Browsers only allow sound after a click on this page. Without the welcome screen there was no click
// yet, so a small "Tap for sound" button waits; the film already plays (text in step) until then.
function soundGate() {
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'soundGate'; b.textContent = '🔊 Tap for sound';
  Object.assign(b.style, { position: 'fixed', left: '50%', top: '1.2rem', transform: 'translateX(-50%)', zIndex: 60, padding: '.55rem 1.2rem', borderRadius: '999px',
    border: '1px solid rgba(233,198,117,.7)', background: 'rgba(12,8,16,.82)', color: '#f3dfa6', font: '600 .9rem/1 Georgia, serif', letterSpacing: '.06em', cursor: 'pointer' });
  const go = (e) => {
    e?.stopPropagation(); b.remove();
    Sfx.ctx?.resume();
    // play the line on screen again, now with its voice
    if (state.beat >= 0) { stopVoice(); const tok = ++state.token; playBeat(state.beat, tok); }
  };
  b.addEventListener('click', go);
  // if the browser already allows sound here, no button is needed
  if (navigator.userActivation?.hasBeenActive) return;
  document.body.appendChild(b);
  // any first click on the film (Next, a Drifter, the candle) also unlocks sound; then the button goes
  const other = (e) => { if (e.target === b) return; window.removeEventListener('pointerdown', other, true); if (b.isConnected) { b.remove(); Sfx.ctx?.resume(); } };
  window.addEventListener('pointerdown', other, true);
}
