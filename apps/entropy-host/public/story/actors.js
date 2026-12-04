// Characters that live: frame players, idle behaviour, speaking states, layout and bubble placement.
const M = 'assets/motion/';
const fr = (set, n) => `${M}${set}/${String(n).padStart(2, '0')}.webp`;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const DEF = {
  nyxara: { kind: 'fade', start: 'visitor', frames: { read: fr('nyxara', 1), visitor: fr('nyxara', 2), left: fr('nyxara', 3), right: fr('nyxara', 4), blink: fr('nyxara', 5) } },
  // 01 and 04 are drawn at a smaller scale, so the turn uses the six that match.
  morvex: { kind: 'fade', start: 'm03', frames: Object.fromEntries([2, 3, 5, 6, 7, 8].map((n) => [`m0${n}`, fr('morvex', n)])) },
  null: { kind: 'fade', start: 'n06', frames: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`n0${n}`, fr('null', n)])) },
  tick: { kind: 'swap', start: 36, frames: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, fr('tick', i + 1)])) },
  aevaryn: { kind: 'still', img: 'assets/characters/aevaryn.webp' },
};

// image width / height, and where the face sits (fractions of the image box)
const RATIO = { nyxara: 1064 / 1479, morvex: 1111 / 1416, null: 1024 / 1536, tick: 1, aevaryn: 600 / 901 };
const FACE = { nyxara: [.34, .82, 0, .27], morvex: [.24, .76, 0, .25], aevaryn: [.28, .72, 0, .22], null: [.28, .72, 0, .3] };

// Morvex's glowing eyes per pose (found from the blue glow in each frame); one point = profile
const EYES = { m02: [[.592, .135], [.624, .140]], m03: [[.494, .128], [.548, .129]], m05: [[.611, .127], [.628, .132]], m06: [[.604, .133]], m07: [[.552, .128], [.616, .139]], m08: [[.666, .134]] };

const preload = new Map();
function load(src) { if (!preload.has(src)) { const i = new Image(); i.decoding = 'async'; i.src = src; preload.set(src, i); } return preload.get(src); }

function haloSVG() {
  let ticks = '';
  for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, r2 = i % 5 ? 92 : 86; ticks += `<line x1="${Math.sin(a) * 98}" y1="${-Math.cos(a) * 98}" x2="${Math.sin(a) * r2}" y2="${-Math.cos(a) * r2}" stroke="#f3cf7a" stroke-width="${i % 5 ? .6 : 1.6}"/>`; }
  return `<svg viewBox="-110 -110 220 220" aria-hidden="true">
    <defs><radialGradient id="hg"><stop offset="0" stop-color="#fff6d8" stop-opacity=".35"/><stop offset="1" stop-color="#f3cf7a" stop-opacity="0"/></radialGradient></defs>
    <circle class="halo-glow" r="60" fill="url(#hg)"/></svg>
    <div class="cl ha"><svg viewBox="-110 -110 220 220"><g opacity=".9"><circle r="102" fill="none" stroke="#f3cf7a" stroke-width="1.2"/>${ticks}</g></svg></div>
    <div class="cl hb"><svg viewBox="-110 -110 220 220"><circle r="74" fill="none" stroke="#d7b8ff" stroke-opacity=".45" stroke-dasharray="3 7"/></svg></div>`;
}

export class Actor {
  constructor(who, pos, host) {
    this.who = who; this.pos = pos; this.def = DEF[who]; this.timers = []; this.speaking = false; this.dead = false; this.mood = 'idle';
    const el = this.el = document.createElement('div');
    el.className = 'actor'; el.dataset.who = who; el.dataset.pos = pos;
    el.innerHTML = `<div class="aura"></div><div class="floor"></div>${this.def.kind === 'still' && who === 'aevaryn' ? `<div class="halo">${haloSVG()}</div>` : ''}<div class="body"></div>${who === 'tick' ? '<div class="perch"></div>' : ''}`;
    const body = el.querySelector('.body');
    body.style.aspectRatio = String(RATIO[who] || 1); // known size before the image loads, so bubbles land right
    if (this.def.kind === 'fade') {
      this.a = document.createElement('img'); this.b = document.createElement('img'); this.a.alt = this.b.alt = who;
      body.append(this.a, this.b); this.front = this.a; this.cur = this.def.start; this.a.src = this.def.frames[this.cur]; this.b.style.opacity = 0;
      Object.values(this.def.frames).forEach(load);
      if (who === 'morvex') this.morvexLife(body);
      if (who === 'null') { // faint after-images that drift off it, like light being pulled away
        this.echoes = [0, 1].map((i) => { const e = document.createElement('img'); e.className = `necho e${i}`; e.alt = ''; e.src = this.def.frames[this.cur]; body.prepend(e); return e; });
      }
    } else if (this.def.kind === 'swap') {
      this.img = document.createElement('img'); this.img.alt = who; body.append(this.img); this.cur = this.def.start; this.img.src = this.def.frames[this.cur];
      [36, 38, 11, 12, 13, 14, 15, 16, 17, 18, 19, 37, 39, 40, 1, 2, 3, 4, 5].forEach((n) => load(this.def.frames[n]));
      setTimeout(() => Object.values(this.def.frames).forEach(load), 2500);
    } else { this.img = document.createElement('img'); this.img.alt = who; this.img.src = this.def.img; body.append(this.img); }
    host.appendChild(el);
  }
  after(ms, fn) { const t = setTimeout(() => { this.timers = this.timers.filter((x) => x !== t); if (!this.dead) fn(); }, ms); this.timers.push(t); }
  clear() { this.timers.forEach(clearTimeout); this.timers = []; }
  destroy() { this.dead = true; this.clear(); this.el.remove(); }

  // cross-fade between registered poses (same framing, so no jump)
  show(name, ms = 420) {
    if (this.def.kind === 'swap') { this.cur = name; this.img.src = this.def.frames[name]; return; }
    if (this.def.kind !== 'fade' || name === this.cur || !this.def.frames[name]) return;
    const back = this.front === this.a ? this.b : this.a;
    back.src = this.def.frames[name]; back.style.transition = this.front.style.transition = `opacity ${ms}ms ease`;
    back.style.opacity = 1; this.front.style.opacity = 0; this.front = back; this.cur = name;
    this.echoes?.forEach((e, i) => setTimeout(() => { if (!this.dead) e.src = this.def.frames[name]; }, 600 + i * 500));
    if (this.shadow) { const s = this.shadow; setTimeout(() => { if (!this.dead) s.src = this.def.frames[name]; }, 450); } // shadow follows a beat late
  }
  // Morvex: nothing glued to his face. Gold coins orbit him like a collector's aura (faster when he talks),
  // and his shadow on the wall lags a beat behind his turns and grows when he speaks.
  morvexLife(body) {
    const sh = this.shadow = document.createElement('img'); sh.className = 'mshadow'; sh.alt = ''; sh.src = this.def.frames[this.cur]; body.prepend(sh);
    const coins = this.coins = [...Array(6)].map((_, i) => { const c = document.createElement('i'); c.className = 'mcoin'; this.el.appendChild(c); return { el: c, a: i / 6 * Math.PI * 2, spin: rand(0, 6), r: rand(.9, 1.1), y: rand(-.06, .06) }; });
    let last = performance.now(); this.dropped = false;
    const tick = (now) => {
      if (this.dead) return;
      const dt = Math.min(50, now - last) / 1000; last = now;
      const w = this.el.offsetWidth, h = this.el.offsetHeight, speed = this.speaking ? 1.1 : .45;
      for (const c of coins) {
        if (this.dropped) { c.vy = (c.vy || 0) + 900 * dt; c.dy = (c.dy || 0) + c.vy * dt; c.el.style.opacity = Math.max(0, 1 - c.dy / (h * .5)); }
        else { c.a += speed * dt; c.dy = 0; c.vy = 0; c.el.style.opacity = ''; }
        c.spin += dt * 5;
        const x = Math.cos(c.a) * w * .55 * c.r, y = Math.sin(c.a) * h * .06 + h * (.5 + c.y) + c.dy, front = Math.sin(c.a) > 0;
        c.el.style.transform = `translate(${x}px, ${y}px) scale(${front ? 1 : .72}) scaleX(${Math.max(.12, Math.abs(Math.cos(c.spin))).toFixed(2)})`;
        c.el.style.zIndex = front ? 4 : 1; c.el.classList.toggle('back', !front);
      }
      this.coinRAF = requestAnimationFrame(tick);
    };
    this.coinRAF = requestAnimationFrame(tick);
  }
  dropCoins() { if (!this.coins) return; this.dropped = true; this.after(6000, () => { this.dropped = false; }); }
  placeEyes() {
    const e = EYES[this.cur] || EYES.m03, dots = this.eyes.querySelectorAll('i');
    dots.forEach((d, i) => { const p = e[i]; d.style.opacity = p ? '' : 0; if (p) { d.style.left = `${p[0] * 100}%`; d.style.top = `${p[1] * 100}%`; } });
  }
  eyeBlink() {
    const t = setTimeout(() => { if (this.dead) return; this.eyes.classList.add('blink'); setTimeout(() => this.eyes?.classList.remove('blink'), 140); this.eyeBlink(); }, rand(2600, 5600));
    this.eyeT = t;
  }
  // frame sequence for the raven: [[frame, ms], ...]
  seq(list, done) { let i = 0; const step = () => { if (i >= list.length) return done?.(); const [f, ms] = list[i++]; this.show(f); this.after(ms, step); }; step(); }

  enter(delay = 300) {
    setTimeout(() => { if (!this.dead) this.el.classList.add('in'); }, delay); // not cleared by speaking changes
    if (this.who === 'tick') this.flyIn(delay);
    else if (this.who !== 'null') this.after(delay + 200, () => this.idle());
  }
  setSpeaking(on) {
    if (this.speaking === on) return; this.speaking = on; this.el.classList.toggle('speaking', on);
    // never cut a flight or The Null's slow fades short; they pick the new state up when done
    if (this.el.classList.contains('flying') || this.el.classList.contains('mid') || (this.who === 'null' && this.mood !== 'present')) return;
    this.clear(); this.idle();
  }

  idle() {
    if (this.dead) return; const w = this.who;
    if (w === 'nyxara') {
      if (this.speaking) {
        this.show('visitor', 500);
        this.after(rand(2600, 5200), () => { this.show(pick(['left', 'right']), 380); this.after(rand(700, 1100), () => this.idle()); });
      } else {
        const r = Math.random();
        if (r < .45) { this.show('read', 700); this.after(rand(3000, 6000), () => this.idle()); }
        else if (r < .8) { this.show('visitor', 600); this.after(rand(2000, 4000), () => this.idle()); }
        else { this.show(pick(['left', 'right']), 450); this.after(rand(900, 1500), () => this.idle()); }
      }
      this.scheduleBlink();
    } else if (w === 'morvex') {
      if (this.speaking) { const g = pick(['m02', 'm05', 'm03']); this.show(g, 650); this.after(rand(1800, 3200), () => this.idle()); }
      else if (Math.random() < .35) this.turn();
      else { this.show('m03', 700); this.after(rand(4000, 8000), () => this.idle()); }
    } else if (w === 'tick') this.tickIdle();
    else if (w === 'null' && this.mood === 'present') { this.show(this.speaking ? 'n03' : 'n02', 1600); this.after(rand(3500, 6000), () => { this.show('n02', 1600); this.after(rand(3000, 5000), () => this.idle()); }); }
  }
  scheduleBlink() {
    if (this.blinkT) return;
    this.blinkT = setTimeout(() => { this.blinkT = null; if (this.dead) return; const keep = this.cur; this.show('blink', 70); setTimeout(() => { if (!this.dead && this.cur === 'blink') this.show(keep === 'blink' ? 'visitor' : keep, 90); }, 150); this.scheduleBlink(); }, rand(3200, 6500));
  }
  turn() { // measured left → front → right → return
    const s = [['m02', 650], ['m03', 900], ['m05', 650], ['m06', 1400], ['m07', 650], ['m08', 1300], ['m03', 2400]];
    let i = 0; const step = () => { if (i >= s.length) return this.idle(); const [f, ms] = s[i++]; this.show(f, 260); this.after(ms, step); }; step();
  }

  // ── Tick: a raven with real idle behaviour
  tickIdle() {
    if (this.speaking) { // beak only moves while his line plays
      const b = [[16, 90], [17, 80], [18, 90], [19, 110], [18, 80], [17, 80], [16, 140]];
      return this.seq(Math.random() < .2 ? [[37, 240], [16, 120]] : b, () => this.after(rand(60, 220), () => this.tickIdle()));
    }
    const r = Math.random();
    const programs = [
      [[36, rand(1800, 3600)]],
      [[36, 900], [38, 110], [36, rand(1500, 2600)]],
      [[11, 300], [12, 420], [13, rand(700, 1200)], [12, 260], [11, 400]],
      [[11, 260], [14, rand(600, 1000)], [15, 420], [11, 380]],
      [[39, rand(900, 1500)], [11, 300]],
      [[40, rand(1200, 1800)], [36, 600]],
      [[1, 90], [2, 90], [3, 90], [4, 110], [5, 320], [4, 90], [3, 90], [2, 90], [1, 200]],
    ];
    const weights = [.26, .22, .16, .14, .1, .06, .06];
    let acc = 0, idx = 0; for (; idx < weights.length; idx++) { acc += weights[idx]; if (r < acc) break; }
    if (idx === 4 && Math.random() < .5) this.onFx?.('chirp'); // a curious little chirp now and then
    if (idx === 6) this.after(400, () => this.onFx?.('feathers', this.bodyRect(), 2)); // the ruffle shakes a feather loose
    this.seq(programs[Math.min(idx, programs.length - 1)], () => this.tickIdle());
  }
  react(kind) {
    if (this.who !== 'tick' || this.el.classList.contains('flying') || this.el.classList.contains('mid')) return; this.clear();
    const seqs = {
      alert: [[11, 120], [13, 260], [14, 260], [13, 220], [14, 220], [11, 300]],
      concern: [[12, 600], [36, 400], [12, 800]],
      curious: [[39, 900], [12, 500], [11, 300]],
      celebrate: [[1, 70], [3, 70], [5, 260], [3, 70], [5, 260], [1, 120]],
      confused: [[12, 300], [15, 300], [12, 300], [11, 200]],
    };
    if (kind === 'celebrate') { this.onFx?.('feathers', this.bodyRect(), 3); this.el.classList.add('hop'); setTimeout(() => this.el.classList.remove('hop'), 900); }
    this.seq(seqs[kind] || seqs.curious, () => this.tickIdle());
  }
  flyIn(delay) { // takeoff off-screen, glide in, brake, land, fold
    const el = this.el; el.classList.add('flying'); this.show(24);
    el.style.setProperty('--fx', `${this.pos === 'left' ? -60 : 60}vw`); el.style.setProperty('--fy', '-30vh');
    this.after(delay, () => {
      el.classList.add('arrive');
      this.seq([[22, 110], [23, 110], [24, 160], [22, 110], [23, 110], [25, 200], [22, 110], [23, 110], [24, 180], [26, 260], [5, 160], [4, 110], [3, 100], [2, 100], [1, 260]], () => {
        el.classList.remove('flying', 'arrive'); this.onFx?.('feathers', this.bodyRect(), 4); this.tickIdle();
      });
    });
  }

  // mid-scene flight to another perch: crouch, take off, flap across, brake, land, fold
  flyTo(x, y) {
    if (this.who !== 'tick' || this.speaking || this.el.classList.contains('flying') || this.el.classList.contains('mid')) return false;
    const el = this.el, now = el.getBoundingClientRect(); this.clear();
    const fromX = now.left + now.width / 2, goingRight = x > fromX;
    el.style.left = `${fromX}px`; el.style.top = `${now.top}px`; el.style.bottom = 'auto';
    el.classList.add('mid'); el.style.setProperty('--flip', goingRight ? -1 : 1); // frames face left
    this.after(330, () => this.onFx?.('feathers', this.bodyRect()));
    this.after(4300, () => this.onFx?.('feathers', this.bodyRect()));
    this.seq([[6, 220], [7, 110], [21, 110]], () => {
      el.classList.add('airborne'); el.style.left = `${x}px`; el.style.top = `${y}px`;
      this.seq([[22, 110], [23, 110], [24, 170], [22, 110], [23, 110], [25, 190], [22, 110], [23, 110], [24, 200]], () => {
        el.classList.remove('airborne');
        this.seq([[26, 260], [5, 150], [4, 100], [3, 100], [2, 100], [1, 260]], () => { el.style.setProperty('--flip', 1); el.classList.remove('mid'); this.tickIdle(); });
      });
    });
    return true;
  }

  // null presence, driven by story cues
  rise() { this.clear(); this.el.classList.add('in'); this.mood = 'present'; this.show('n06', 10); this.after(60, () => { this.show('n01', 1800); this.after(2000, () => { this.show('n02', 1800); this.after(1900, () => this.idle()); }); }); }
  recede() { this.clear(); this.mood = 'gone'; this.show('n04', 1600); this.after(1700, () => { this.show('n05', 1800); this.after(1900, () => { this.show('n06', 2000); this.after(2000, () => this.el.classList.add('gone')); }); }); }

  faceRect() {
    const r = this.el.querySelector('.body').getBoundingClientRect();
    if (this.who === 'tick') return r;
    const [x0, x1, y0, y1] = FACE[this.who] || [.22, .78, 0, .34];
    return { left: r.left + r.width * x0, right: r.left + r.width * x1, top: r.top + r.height * y0, bottom: r.top + r.height * y1, width: r.width * (x1 - x0), height: r.height * (y1 - y0) };
  }
  bodyRect() { return this.el.querySelector('.body').getBoundingClientRect(); }
}

// ── speech bubble placement: never on a face, never on a panel
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
export function placeBubble(b, speaker, others, avoidEls) {
  const W = innerWidth, H = innerHeight, bw = b.offsetWidth, bh = b.offsetHeight, gap = 18;
  const avoid = [...others.map((o) => o.faceRect()), ...avoidEls.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0)];
  let cands = [];
  if (W < 820) { // phone: boxes live in a top band, above everyone
    const sx = speaker ? speaker.bodyRect() : null;
    const tail = sx ? 'down' : 'none';
    cands = [{ x: W / 2 - bw / 2, y: 52, tail }, { x: W / 2 - bw / 2, y: H * .3, tail }];
    const c = cands.map((c) => ({ ...c, rect: { left: c.x, top: c.y, right: c.x + bw, bottom: c.y + bh } })).sort((a, b) => avoid.reduce((s, r) => s + overlap(a.rect, r), 0) - avoid.reduce((s, r) => s + overlap(b.rect, r), 0))[0];
    b.style.left = `${Math.max(8, c.x)}px`; b.style.top = `${c.y}px`; b.dataset.tail = c.tail;
    if (sx) b.style.setProperty('--tx', `${Math.max(16, Math.min(bw - 30, sx.left + sx.width / 2 - Math.max(8, c.x) - 13))}px`);
    return;
  }
  if (speaker) {
    const r = speaker.bodyRect(), f = speaker.faceRect(); avoid.push(f);
    const headY = f.top + (f.bottom - f.top) * .3;
    const toRight = (r.left + r.width / 2) < W / 2;
    const sideX = toRight ? f.right + gap : f.left - gap - bw;
    cands = [
      { x: sideX, y: headY - 20, tail: toRight ? 'left' : 'right' },
      { x: sideX, y: Math.max(56, f.top - bh * .2), tail: toRight ? 'left' : 'right' },
      { x: toRight ? f.right + gap : f.left - gap - bw, y: 56, tail: toRight ? 'left' : 'right' },
      { x: (f.left + f.right) / 2 - bw / 2, y: Math.max(56, f.top - bh - gap), tail: 'down' },
      { x: W / 2 - bw / 2, y: 56, tail: 'none' },
    ];
    // a speaker in the middle talks from above the head, so the box never lands on a neighbour
    if (speaker.pos === 'center') cands.unshift({ x: (f.left + f.right) / 2 - bw / 2, y: Math.max(56, f.top - bh - gap), tail: 'down' }, { x: f.right + gap, y: headY - 20, tail: 'left' });
  } else cands = [{ x: W / 2 - bw / 2, y: H * .7, tail: 'none' }, { x: W / 2 - bw / 2, y: 56, tail: 'none' }];
  let best = null, bestScore = Infinity;
  for (const c of cands) {
    const x = Math.max(12, Math.min(W - bw - 12, c.x)), y = Math.max(52, Math.min(H - bh - 70, c.y));
    const rect = { left: x, top: y, right: x + bw, bottom: y + bh };
    const score = avoid.reduce((s, a) => s + overlap(rect, a), 0) + (c.tail === 'none' ? 4000 : 0);
    if (score < bestScore) { bestScore = score; best = { ...c, x, y }; } if (score === 0) break;
  }
  b.style.left = `${best.x}px`; b.style.top = `${best.y}px`; b.dataset.tail = best.tail;
}
