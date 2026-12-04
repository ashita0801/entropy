// Real sound files: one-shots, loops, scene stings and ambience beds, mixed with Web Audio.
// Files: audio/sfx/<name>.mp3 (see sound-map.js). Anything missing quietly falls back to the synth sounds.
import { SFX, LOOPS, AMBIENCE, SCENE_STING } from './sound-map.js';

// Mix (owner, 2026-12-04): background low and soft but audible; dialogue always clearly on top.
// Voices are levelled to -16 LUFS (tools/voice/loud.mjs); backgrounds are made at -26 LUFS and low-passed
// (tools/prep-sfx.mjs). With these gains the background sits about 25 dB under a voice while someone speaks,
// and about 20 dB under in the quiet between lines. Effects dip a little under speech so no word is covered.
const BED = .6;         // ambience bed, between lines (about 20 dB under a voice)
const BED_UNDER = .35;  // ambience bed while someone speaks (about 25 dB under): still there, never in the way
const LOOP_UNDER = .45; // loops (ticking) keep this share of their level while someone speaks
const LOOP_SCALE = 1.5; // every loop plays at this share of the level the engine asks for
const FX = .7, FX_UNDER = .45; // one-shot effects, and while someone speaks

export const Bank = {
  ctx: null, fx: null, bed: null, cache: new Map(), loops: {}, beds: [], mood: null, ducked: false, bedOn: (localStorage.getItem('entropy-bed') ?? '1') === '1',
  init(ctx, out) {
    if (this.ctx) return; this.ctx = ctx;
    this.fx = ctx.createGain(); this.fx.gain.value = FX; this.fx.connect(out);
    this.bed = ctx.createGain(); this.bed.gain.value = this.bedOn ? BED : 0; this.bed.connect(out);
    // loops (ticking, wind) are background too: they sit on their own bus and duck under voices with the bed
    this.loopBus = ctx.createGain(); this.loopBus.gain.value = 1; this.loopBus.connect(out);
  },
  // a short piece of a file (a single tick cut from a ticking recording)
  playCut(file, start, dur, vol = .5) {
    if (!this.ctx) return;
    this.load(file).then((buf) => { if (!buf) return; const s = this.ctx.createBufferSource(); s.buffer = buf; const g = this.ctx.createGain(); const t = this.ctx.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.setValueAtTime(vol, t + dur - .08); g.gain.linearRampToValueAtTime(0, t + dur);
      s.connect(g); g.connect(this.fx); s.start(t, start, dur); });
  },
  has(key) { return !!SFX[key]; },
  load(file) {
    if (!this.cache.has(file)) this.cache.set(file, fetch(`audio/sfx/${file}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => this.ctx.decodeAudioData(b)).catch(() => null));
    return this.cache.get(file);
  },
  preload(keys) { if (this.ctx) keys.forEach((k) => { const f = SFX[k]; if (f) this.load(f); }); },
  // one-shot; returns false when there is no file for this key (caller can use its synth sound)
  play(key, vol = 1, rate = 1) {
    const file = SFX[key]; if (!file || !this.ctx) return false;
    this.load(file).then((buf) => { if (!buf) return; const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; const g = this.ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(this.fx); s.start(); });
    return true;
  },
  // a 10 s opening sound under each scene title
  sting(sceneId, vol = .22) { const f = SCENE_STING[sceneId]; if (!f || !this.ctx) return; this.load(f).then((buf) => { if (!buf) return; const s = this.ctx.createBufferSource(); s.buffer = buf; const g = this.ctx.createGain(); const t = this.ctx.currentTime; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .6); g.gain.setValueAtTime(vol, t + 3); g.gain.linearRampToValueAtTime(0, t + 5.5); s.connect(g); g.connect(this.fx); s.start(); s.stop(t + 5.6); }); },
  // looping sound that fades in and out (ticking clock, rain)
  loop(name, on, vol = .5) {
    const file = LOOPS[name]; if (!file || !this.ctx) return false;
    const cur = this.loops[name];
    if (!on) { if (cur) { this.fade(cur.g, 0, 1.2); setTimeout(() => cur.s.stop(), 1400); delete this.loops[name]; } return true; }
    if (cur) return true;
    const rec = this.loops[name] = { s: null, g: this.ctx.createGain() }; rec.g.gain.value = 0; rec.g.connect(this.loopBus);
    // loops build slowly, like a film score, never snap in
    this.load(file).then((buf) => { if (!buf || this.loops[name] !== rec) return; const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(rec.g); s.start(); rec.s = s; this.fade(rec.g, vol * LOOP_SCALE, 6); });
    rec.s = { stop() {} };
    return true;
  },
  // background bed for a mood: up to two looping layers, cross-faded from the last scene
  setBed(mood) {
    if (!this.ctx || mood === this.mood) return !!AMBIENCE[mood]; this.mood = mood;
    // the old scene's sound ends fully (1.5 s fade, then a breath of silence) before the new bed begins
    const old = this.beds; this.beds = [];
    old.forEach((b) => { this.fade(b.g, 0, 1.5); setTimeout(() => { b.stopAll?.(); try { b.s?.stop(); } catch {} }, 1600); });
    const layers = AMBIENCE[mood]; if (!layers) return false;
    const wait = old.length ? 2000 : 0;
    layers.forEach((file, i) => {
      const b = { s: null, g: this.ctx.createGain() }; b.g.gain.value = 0; b.g.connect(this.bed); this.beds.push(b);
      this.load(file).then((buf) => setTimeout(() => { if (!buf || !this.beds.includes(b)) return; this.seamless(b, buf); this.fade(b.g, i ? .18 : .8, 4); }, wait));
    });
    return true;
  },
  // all loops fade out and stop (scene change)
  stopLoops(sec = 1.5) { Object.keys(this.loops).forEach((name) => { const cur = this.loops[name]; this.fade(cur.g, 0, sec); setTimeout(() => cur.s.stop(), sec * 1000 + 100); delete this.loops[name]; }); },
  // loop by overlapping copies with a 3 s cross-fade, so the seam is never heard
  seamless(b, buf) {
    const X = Math.min(3, buf.duration / 4), len = buf.duration - X;
    let next = this.ctx.currentTime + .05, offset = Math.random() * Math.max(0, len - 1);
    const one = () => {
      if (!this.beds.includes(b)) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; s.connect(g); g.connect(b.g);
      const dur = buf.duration - offset, t = next;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + X); g.gain.setValueAtTime(1, t + dur - X); g.gain.linearRampToValueAtTime(0, t + dur);
      s.start(t, offset); s.stop(t + dur + .05); b.s = s; (b.all ||= []).push(s); if (b.all.length > 3) b.all.shift();
      next = t + dur - X; offset = 0;
      b.timer = setTimeout(one, Math.max(200, (next - this.ctx.currentTime - 1) * 1000));
    };
    one();
    b.stopAll = () => { clearTimeout(b.timer); (b.all || []).forEach((x) => { try { x.stop(); } catch {} }); };
  },
  // voices sit on top: the ambience dips while someone speaks
  duck(on) {
    if (!this.ctx || this.ducked === on) return; this.ducked = on;
    if (this.bedOn) this.fade(this.bed, on ? BED_UNDER : BED, on ? .4 : 1.5);
    this.fade(this.loopBus, on ? LOOP_UNDER : 1, on ? .4 : 1.5);
    this.fade(this.fx, on ? FX_UNDER : FX, on ? .3 : 1.2);
  },
  toggleBed() { this.bedOn = !this.bedOn; localStorage.setItem('entropy-bed', this.bedOn ? '1' : '0'); if (this.ctx) this.fade(this.bed, this.bedOn ? (this.ducked ? BED_UNDER : BED) : 0, .8); return this.bedOn; },
  fade(g, to, sec) { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + sec); },
};
