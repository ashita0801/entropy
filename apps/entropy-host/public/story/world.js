// Living world layer: depth particles per realm, parallax, bursts, smoke.
// One shared rAF loop. Pauses when the tab is hidden.
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ☉☽♄♃✶⟡';

// Particle families. z = depth 0 (far) .. 1 (near camera).
const REALMS = {
  void:        { stars: 180, meteor: 1 },
  archive:     { dust: 70, runes: 10, motes: 14 },
  spire:       { dust: 80, motes: 26, runes: 9, sparks: 5 },
  abyss:       { dust: 60, embers: 46, runes: 6, smokeAmb: 5 },
  observatory: { stars: 120, orbit: 46, flashes: 1, motes: 20, meteor: 1 },
  candle:      { dust: 30, motes: 6 },
  null:        { stars: 60, sink: 50, meteor: 1 },
  dawn:        { stars: 120, dust: 40, meteor: 1 },
};

const GLOW = new Map();
function glow(rgb) { // a soft round glow, drawn once per colour and reused
  if (GLOW.has(rgb)) return GLOW.get(rgb);
  const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.25, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); GLOW.set(rgb, s); return s;
}
const halo = (c, rgb, x, y, r, a) => { c.globalAlpha = Math.max(0, Math.min(1, a)); c.drawImage(glow(rgb), x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; };

export const World = {
  cv: null, c: null, w: 0, h: 0, dpr: 1, parts: [], bursts: [], realm: 'void', running: true, reduce: false,
  mouse: { x: 0, y: 0, tx: 0, ty: 0 }, sinkAt: null, gatherT: -1, last: 0, layers: [],

  // canvas = ambient particles behind the cast; front = sparks, runes, smoke drawn in front of the cast
  init(canvas, layers, front) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.layers = layers; this.fcv = front; this.f = front?.getContext('2d');
    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => { this.mouse.tx = (e.clientX / this.w - .5); this.mouse.ty = (e.clientY / this.h - .5); });
    document.addEventListener('visibilitychange', () => { this.running = !document.hidden; if (this.running && !this.ticking) { this.ticking = true; this.last = 0; requestAnimationFrame((t) => this.loop(t)); } });
    this.resize(); this.ticking = true; requestAnimationFrame((t) => this.loop(t));
  },
  resize() { this.dpr = Math.min(devicePixelRatio || 1, 1.5); this.w = innerWidth; this.h = innerHeight; for (const cv of [this.cv, this.fcv]) if (cv) { cv.width = this.w * this.dpr; cv.height = this.h * this.dpr; cv.getContext('2d').setTransform(this.dpr, 0, 0, this.dpr, 0, 0); } },
  density() { const a = (this.w * this.h) / (1440 * 900); return Math.max(.35, Math.min(1.2, a)); },

  setRealm(realm, extra = []) {
    this.realm = realm; this.parts = []; this.gatherT = -1; this.sinkAt = null;
    const spec = { ...(REALMS[realm] || REALMS.void) };
    if (extra.includes('coins')) spec.coins = 30;
    const k = this.density();
    for (const [fam, n] of Object.entries(spec)) for (let i = 0; i < Math.round(n * k); i++) this.parts.push(this.spawn(fam, true));
  },
  spawn(fam, initial) {
    const z = Math.pow(Math.random(), 1.6); // most are far away
    const p = { fam, z, x: rand(0, this.w), y: rand(0, this.h), ph: rand(0, TAU), life: rand(.4, 1), age: initial ? rand(0, 1) : 0 };
    switch (fam) {
      case 'stars': p.r = rand(.3, 1.5) * (.6 + z); p.v = .02 + z * .08; break;
      case 'dust': p.r = rand(.5, 1.4) + z * 2.6; p.v = .08 + z * .5; p.drift = rand(-.15, .15); break;
      case 'motes': p.r = rand(.8, 1.6) + z * 2; p.v = .05 + z * .25; p.col = '140,230,255'; break;
      case 'embers': p.r = rand(.6, 1.4) + z * 2.4; p.v = .3 + z * 1.1; break;
      case 'runes': p.ch = RUNES[(Math.random() * RUNES.length) | 0]; p.size = 10 + z * 18; p.v = .06 + z * .2; p.rot = rand(-.5, .5); break;
      case 'sparks': p.reset = true; this.sparkPath(p); break;
      case 'orbit': p.a = rand(0, TAU); p.rx = rand(.18, .42); p.ry = p.rx * rand(.22, .5); p.tilt = rand(-.5, .5); p.v = rand(.0015, .006) * (Math.random() < .5 ? -1 : 1); p.r = rand(.8, 2.4); break;
      case 'flashes': p.t = rand(0, 200); break;
      case 'smokeAmb': p.r = rand(60, 140); p.v = rand(.05, .15); p.y = rand(this.h * .5, this.h); break;
      case 'coins': p.y = rand(-this.h, 0); p.r = 4 + z * 8; p.v = .8 + z * 2.2; break;
      case 'sink': p.r = rand(.6, 1.8); break;
      case 'meteor': p.t = rand(120, 400); p.on = 0; break;
    }
    return p;
  },
  sparkPath(p) { // sparks run along an arc around a "mechanism" point near the edges
    p.cx = rand(0, 1) < .5 ? rand(.02, .2) * this.w : rand(.8, .98) * this.w; p.cy = rand(.15, .75) * this.h;
    p.R = rand(40, 140); p.a = rand(0, TAU); p.spd = rand(.02, .05) * (Math.random() < .5 ? -1 : 1); p.ttl = rand(40, 90); p.age = 0;
  },
  gather() { this.gatherT = 0; for (let i = 0; i < 220; i++) this.parts.push({ fam: 'g', x: rand(0, this.w), y: rand(0, this.h), a: rand(0, TAU), rr: rand(.7, 1.05), r: rand(.6, 2), ph: rand(0, 6), z: .5 }); },
  sink(x, y) { this.sinkAt = x == null ? null : { x, y }; },
  burst(x, y, color = '243,207,122', n = 90, speed = 5) { if (this.reduce) n = Math.min(n, 20); for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(.5, speed); this.bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 1, r: rand(1, 3.2), c: color }); } },
  smoke(x, y, n = 46) { for (let i = 0; i < n; i++) setTimeout(() => this.bursts.push({ x: x + rand(-3, 3), y, vx: rand(-.25, .25), vy: rand(-1.3, -.6), life: 1, r: rand(3, 7), c: '210,205,215', smoke: true, wob: rand(0, 6) }), i * 55); },
  spark(x, y, c = '255,190,90', up = 1) { if (this.reduce || !this.running) return; this.bursts.push({ x: x + rand(-2, 2), y, vx: rand(-.25, .25), vy: rand(-1.4, -.6) * up, life: 1, r: rand(.6, 1.5), c, fade: .018 }); },
  // soft motes that drift slowly (book runes rising, stardust falling)
  mote(x, y, c, dir = -1, kind) { if (this.reduce || !this.running) return; this.bursts.push({ x: x + rand(-18, 18), y: y + rand(-10, 10), vx: rand(-.35, .35), vy: rand(.4, 1) * dir, life: 1, r: rand(2, 3.6), c, fade: .0075, glow: 1, ch: kind === 'rune' ? RUNES[(Math.random() * RUNES.length) | 0] : null, star: kind === 'star' }); },
  trail(x, y, color) { this.bursts.push({ x, y, vx: rand(-.2, .2), vy: rand(-.4, .1), life: .8, r: rand(1, 2.4), c: color, fade: .02 }); },

  loop(t) {
    if (!this.running) { this.ticking = false; return; }
    const dt = Math.min(50, t - (this.last || t)) / 16.7; this.last = t;
    const m = this.mouse; m.x += (m.tx - m.x) * .04; m.y += (m.ty - m.y) * .04;
    const still = this.reduce ? 0 : 1;
    // parallax: background moves least, props a little more
    if (!this.reduce) for (const [el, depth] of this.layers) if (el) el.style.translate = `${(-m.x * depth).toFixed(1)}px ${(-m.y * depth).toFixed(1)}px`;
    const c = this.c; c.clearRect(0, 0, this.w, this.h);
    const cx = this.w / 2, cy = this.h * .46, R = Math.min(this.w, this.h) * .34;
    if (this.gatherT >= 0) this.gatherT = Math.min(1, this.gatherT + (still ? .004 * dt : 1));
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]; p.ph += .02 * dt; const px = -m.x * 40 * p.z, py = -m.y * 26 * p.z;
      switch (p.fam) {
        case 'stars': { p.x -= p.v * dt * still; if (p.x < -2) p.x = this.w + 2; const a = .25 + Math.sin(p.ph * (1 + p.z)) * .25 + p.z * .3; c.fillStyle = `rgba(255,244,220,${a})`; c.beginPath(); c.arc(p.x + px, p.y + py, p.r, 0, TAU); c.fill(); break; }
        case 'dust': case 'motes': {
          p.y -= p.v * dt * still; p.x += (Math.sin(p.ph) * .25 + (p.drift || 0)) * still * dt;
          if (p.y < -10) { Object.assign(p, this.spawn(p.fam)); p.y = this.h + 10; }
          const a = (.15 + p.z * .5) * (.6 + Math.sin(p.ph * 1.3) * .4);
          if (p.z > .7) halo(c, p.fam === 'motes' ? '140,230,255' : '255,200,120', p.x + px, p.y + py, p.r * 5, a * .6);
          c.fillStyle = `rgba(${p.col || '243,207,122'},${a})`; c.beginPath(); c.arc(p.x + px, p.y + py, p.r, 0, TAU); c.fill(); break;
        }
        case 'embers': {
          p.y -= p.v * dt * still; p.x += Math.sin(p.ph * 1.7) * .5 * still; if (p.y < -10) { Object.assign(p, this.spawn('embers')); p.y = this.h + 10; }
          const a = (.35 + p.z * .5) * (.6 + Math.sin(p.ph * 3) * .4); halo(c, '255,140,40', p.x + px, p.y + py, p.r * 4.5, a * .7);
          c.fillStyle = `rgba(255,${(150 + Math.sin(p.ph) * 50) | 0},60,${a})`; c.beginPath(); c.arc(p.x + px, p.y + py, p.r, 0, TAU); c.fill(); break;
        }
        case 'runes': {
          p.y -= p.v * dt * still; p.age += .002 * dt; if (p.y < -30 || p.age > 1) { Object.assign(p, this.spawn('runes')); p.y = this.h * rand(.4, 1); }
          const a = Math.sin(Math.min(1, p.age) * Math.PI) * (.12 + p.z * .3);
          c.save(); c.translate(p.x + px, p.y + py); c.rotate(p.rot + Math.sin(p.ph) * .2); c.font = `${p.size | 0}px serif`; c.fillStyle = `rgba(255,220,150,${a * 1.2})`; c.fillText(p.ch, 0, 0); c.restore(); break;
        }
        case 'sparks': {
          p.age += dt; p.a += p.spd * dt * still; if (p.age > p.ttl) this.sparkPath(p);
          const life = 1 - p.age / p.ttl, x = p.cx + Math.cos(p.a) * p.R, y = p.cy + Math.sin(p.a) * p.R;
          halo(c, '255,210,120', x + px, y + py, 9, life * .8); c.fillStyle = `rgba(255,230,160,${life * .9})`; c.beginPath(); c.arc(x + px, y + py, 1.6, 0, TAU); c.fill();
          c.strokeStyle = `rgba(255,210,120,${life * .35})`; c.lineWidth = 1; c.beginPath(); c.arc(p.cx + px, p.cy + py, p.R, p.a - p.spd * 14, p.a, p.spd < 0); c.stroke(); break;
        }
        case 'orbit': {
          p.a += p.v * dt * (still || .0); const ox = Math.cos(p.a) * p.rx * this.w, oy = Math.sin(p.a) * p.ry * this.h;
          const x = cx + ox * Math.cos(p.tilt) - oy * Math.sin(p.tilt), y = cy + ox * Math.sin(p.tilt) + oy * Math.cos(p.tilt);
          const front = Math.sin(p.a) > 0; if (front) halo(c, '255,236,160', x, y, p.r * 6, .5); c.fillStyle = `rgba(255,236,190,${front ? .85 : .3})`; c.beginPath(); c.arc(x, y, p.r * (front ? 1.3 : .8), 0, TAU); c.fill(); break;
        }
        case 'flashes': {
          p.t -= dt; if (p.t < 0 && still) { p.t = rand(80, 260); p.fx = rand(.1, .9) * this.w; p.fy = rand(.05, .6) * this.h; p.fl = 1; }
          if (p.fl > 0) { p.fl -= .04 * dt; const g = c.createRadialGradient(p.fx, p.fy, 0, p.fx, p.fy, 26); g.addColorStop(0, `rgba(255,255,255,${p.fl})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(p.fx - 26, p.fy - 26, 52, 52); c.fillStyle = `rgba(255,255,255,${p.fl * .8})`; c.fillRect(p.fx - 18 * p.fl, p.fy - .5, 36 * p.fl, 1); c.fillRect(p.fx - .5, p.fy - 18 * p.fl, 1, 36 * p.fl); }
          break;
        }
        case 'smokeAmb': {
          p.x += p.v * dt * still; if (p.x > this.w + p.r) p.x = -p.r;
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, 'rgba(120,80,60,.07)'); g.addColorStop(1, 'rgba(120,80,60,0)'); c.fillStyle = g; c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); break;
        }
        case 'coins': {
          p.y += p.v * dt * still; if (p.y > this.h + 20) { p.y = -20; p.x = rand(0, this.w); }
          const sx = Math.abs(Math.cos(p.ph * 2)); c.fillStyle = `rgba(243,${(190 + sx * 40) | 0},90,${.5 + p.z * .4})`; c.beginPath(); c.ellipse(p.x + px, p.y + py, p.r * Math.max(.15, sx), p.r, 0, 0, TAU); c.fill(); break;
        }
        case 'sink': { // motes drawn towards The Null and swallowed
          const tx = this.sinkAt ? this.sinkAt.x : cx, ty = this.sinkAt ? this.sinkAt.y : cy;
          const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
          if (this.sinkAt && still) { p.x += dx / d * (.4 + 60 / (d + 20)) * dt; p.y += dy / d * (.4 + 60 / (d + 20)) * dt; }
          if (d < 24) { Object.assign(p, this.spawn('sink')); continue; }
          c.fillStyle = `rgba(190,200,230,${Math.min(.6, d / 600)})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); break;
        }
        case 'meteor': { // a shooting star now and then
          p.t -= dt * still; if (p.t < 0 && !p.on) { p.on = 1; p.mx = rand(.1, .8) * this.w; p.my = rand(0, .35) * this.h; p.vx = rand(9, 15); p.vy = rand(3, 6); p.ml = 1; }
          if (p.on) { p.mx += p.vx * dt; p.my += p.vy * dt; p.ml -= .02 * dt;
            const g = c.createLinearGradient(p.mx, p.my, p.mx - p.vx * 10, p.my - p.vy * 10); g.addColorStop(0, `rgba(255,246,220,${p.ml})`); g.addColorStop(1, 'rgba(255,246,220,0)');
            c.strokeStyle = g; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p.mx, p.my); c.lineTo(p.mx - p.vx * 10, p.my - p.vy * 10); c.stroke();
            if (p.ml <= 0) { p.on = 0; p.t = rand(240, 600); } }
          break;
        }
        case 'g': {
          p.a += .004 * dt * still; const tx = cx + Math.cos(p.a) * R * p.rr, ty = cy + Math.sin(p.a) * R * p.rr, k = this.gatherT;
          p.x += still ? (tx - p.x) * .02 * k * dt : (tx - p.x); p.y += still ? (ty - p.y) * .02 * k * dt : (ty - p.y);
          c.fillStyle = `rgba(255,215,130,${.3 + Math.sin(p.ph) * .3 + k * .3})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); break;
        }
      }
    }
    const back = c; if (this.f) { this.f.clearRect(0, 0, this.w, this.h); } { const c = this.f || back;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.smoke) { b.r += .12 * dt; b.wob += .05 * dt; b.vx = Math.sin(b.wob) * .35; } else if (!b.fade) b.vy += .06 * dt;
      b.life -= (b.fade || (b.smoke ? .007 : .012)) * dt; if (b.life <= 0) { this.bursts.splice(i, 1); continue; }
      if (b.glow) halo(c, b.c, b.x, b.y, b.r * 7, b.life * .55);
      c.fillStyle = `rgba(${b.c},${b.life * (b.smoke ? .22 : .95)})`;
      if (b.ch) { c.font = `${(14 + b.r * 3) | 0}px serif`; c.fillText(b.ch, b.x, b.y); }
      else if (b.star) { const s = b.r * 3.2; c.fillRect(b.x - s, b.y - .7, s * 2, 1.4); c.fillRect(b.x - .7, b.y - s, 1.4, s * 2); c.beginPath(); c.arc(b.x, b.y, b.r * .8, 0, TAU); c.fill(); }
      else { c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill(); }

    }
    }
    requestAnimationFrame((tt) => this.loop(tt));
  },
};
