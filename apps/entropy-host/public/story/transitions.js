// Cinematic scene changes. Each kind has an "out" (covers the old scene) and an "in" (reveals the new one).
// Built with the Web Animations API so every step has a real "finished" promise and always cleans up.
const $ = (s) => document.querySelector(s);
const wait = (a) => a.finished.catch(() => {});
const OUT = 900, IN = 1000;

// which change plays when entering each scene (going forward). Back-steps and reduced motion use a plain fade.
export const TRANSITION = {
  s02: 'fade',     // prologue → Act I: keep the approved quiet fade
  s03: 'gears',    // into the Clockspire: through the clockwork
  s04: 'iris', s05: 'iris', s06: 'iris', s07: 'iris', s08: 'iris',
  s09: 'astrolabe', // into the Observatory: gold rings draw in the dark, then open onto the chamber
  s10: 'descend',  // down the golden chain into the Gilded Abyss
  s11: 'irisGold', s12: 'irisGold', s13: 'irisGold', s14: 'irisGold',
  s15: 'zoom',     // the two realms seen together
  s16: 'ink',      // The Null: darkness bleeds in
  s17: 'iris',
  s18: 'bloom',    // the Last Hour: light returns
};

function layer() {
  let t = $('#trans');
  if (!t) { t = document.createElement('div'); t.id = 'trans'; $('#stage').appendChild(t); }
  t.innerHTML = ''; t.className = 'on'; return t;
}
const el = (parent, cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; };

function gearSVG(teeth) {
  let d = ''; const R = 48, r = 41;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2, s = Math.PI / teeth; [[a - s * .85, r], [a - s * .45, R], [a + s * .45, R], [a + s * .85, r]].forEach(([t, rr], j) => { d += `${i || j ? 'L' : 'M'}${(Math.cos(t) * rr).toFixed(1)} ${(Math.sin(t) * rr).toFixed(1)} `; }); }
  return `<svg viewBox="-50 -50 100 100"><defs><radialGradient id="tg"><stop offset="0" stop-color="#2a1d10"/><stop offset=".7" stop-color="#150e08"/><stop offset="1" stop-color="#3a2810"/></radialGradient></defs>
    <path d="${d}Z" fill="url(#tg)" stroke="#c9973f" stroke-width=".8"/><circle r="30" fill="none" stroke="#8a6326" stroke-width="1.2"/><circle r="9" fill="#0d0905" stroke="#c9973f" stroke-width="1"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${Math.cos(i * 1.047) * 9}" y1="${Math.sin(i * 1.047) * 9}" x2="${Math.cos(i * 1.047) * 30}" y2="${Math.sin(i * 1.047) * 30}" stroke="#8a6326" stroke-width="2.2"/>`).join('')}</svg>`;
}

// The Observatory's clock: roman numerals, a ring of old sky symbols turning the other way, slow hands,
// and two small lights travelling the tilted orbit. All drawn in thin gold on the night.
function clockFace() {
  const N = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  const num = N.map((t, i) => { const a = i / 12 * Math.PI * 2 - Math.PI / 2; return `<text x="${(Math.cos(a) * 41).toFixed(2)}" y="${(Math.sin(a) * 41).toFixed(2)}" transform="rotate(${i * 30} ${(Math.cos(a) * 41).toFixed(2)} ${(Math.sin(a) * 41).toFixed(2)})">${t}</text>`; }).join('');
  const G = ['☉', '☽', '☿', '♀', '♂', '♃', '♄', '✶', '☊', '☋', '⚹', '✦', '✧', '⚝']; // no zodiac signs: browsers draw those as coloured emoji
  const gly = G.map((t, i) => { const a = i / G.length * Math.PI * 2; return `<text x="${(Math.cos(a) * 25.5).toFixed(2)}" y="${(Math.sin(a) * 25.5).toFixed(2)}">${t}</text>`; }).join('');
  const T = 'font-family:Georgia,serif;text-anchor:middle;dominant-baseline:central;fill:#e8c77a';
  return `<g class="num" opacity="0" style="${T};font-size:3.1px;letter-spacing:.2px">${num}</g>
    <g class="gly" opacity="0" style="${T};font-size:3.4px;fill-opacity:.8">${gly}</g>
    <circle r="17.5" fill="none" stroke="#e8c77a" stroke-width=".15" stroke-opacity=".5" stroke-dasharray=".6 1.4"/>
    <g class="hh" opacity="0"><line y2="-12" stroke="#f3dca0" stroke-width=".7" stroke-linecap="round"/></g>
    <g class="hm" opacity="0"><line y2="-19" stroke="#f3dca0" stroke-width=".4" stroke-linecap="round"/><circle cy="-19" r=".6" fill="#fff3c4"/></g>
    <circle r="1.1" fill="#f3dca0"/>
    <g transform="rotate(-18)"><g class="orb"><circle cx="46" r=".9" fill="#fff3c4"/></g></g>`;
}
// keeps the clock's parts turning for as long as the transition is on screen (cleared with the layer)
function turnClock(s) {
  const spin = (sel, deg, ms, sx = 1, sy = 1) => { const g = s.querySelector(sel); if (!g) return; g.style.transformOrigin = '0px 0px'; g.style.transformBox = 'view-box';
    g.animate([{ transform: `scale(${sx},${sy}) rotate(0deg)` }, { transform: `scale(${sx},${sy}) rotate(${deg}deg)` }], { duration: ms, iterations: Infinity }); };
  spin('.num', 360, 60000); spin('.gly', -360, 26000); spin('.hm', 360, 4200); spin('.hh', 360, 30000);
  // the orbit is an ellipse: squash a circle path by moving the lights along it in x/y
  const orb = s.querySelector('.orb'); if (orb) orb.animate(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return { transform: `translate(${(Math.cos(a) * 46 - 46).toFixed(2)}px, ${(Math.sin(a) * 15).toFixed(2)}px)` }; }), { duration: 7000, iterations: Infinity });
  ['.num', '.gly', '.hh', '.hm'].forEach((sel, i) => s.querySelector(sel)?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 250 + i * 120, fill: 'forwards' }));
}

const KINDS = {
  // a celestial ring closes on the old scene and opens on the new one
  iris: {
    async out(t, gold) {
      t.classList.add(gold ? 'gold' : 'blue');
      const m = el(t, 'tr-iris'), ring = el(t, 'tr-ring');
      await Promise.all([
        wait(m.animate([{ '--r': '150vmax' }, { '--r': '0vmax' }], { duration: OUT, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' })),
        wait(ring.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }], { duration: OUT, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' })),
      ]);
    },
    async in(t) {
      const m = t.querySelector('.tr-iris'), ring = t.querySelector('.tr-ring');
      await Promise.all([
        wait(m.animate([{ '--r': '0vmax' }, { '--r': '150vmax' }], { duration: IN, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })),
        wait(ring.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: .2 }], { duration: IN, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })),
      ]);
    },
  },
  // two great gears roll in from the sides, meet, then roll away
  gears: {
    async out(t) {
      const bd = el(t, 'tr-back'), a = el(t, 'tr-gear l', gearSVG(18)), b = el(t, 'tr-gear r', gearSVG(14));
      await Promise.all([
        wait(bd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OUT, delay: 300, fill: 'forwards' })),
        wait(a.animate([{ transform: 'translate(-160%,-50%) rotate(-140deg)' }, { transform: 'translate(-62%,-50%) rotate(0deg)' }], { duration: OUT + 200, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' })),
        wait(b.animate([{ transform: 'translate(60%,-50%) rotate(140deg)' }, { transform: 'translate(-38%,-50%) rotate(0deg)' }], { duration: OUT + 200, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' })),
      ]);
    },
    async in(t) {
      const [bd, a, b] = [t.querySelector('.tr-back'), t.querySelector('.tr-gear.l'), t.querySelector('.tr-gear.r')];
      await Promise.all([
        wait(bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: IN * .6, fill: 'forwards' })),
        wait(a.animate([{ transform: 'translate(-62%,-50%) rotate(0deg)' }, { transform: 'translate(-170%,-50%) rotate(160deg)' }], { duration: IN + 200, easing: 'cubic-bezier(.6,0,.6,1)', fill: 'forwards' })),
        wait(b.animate([{ transform: 'translate(-38%,-50%) rotate(0deg)' }, { transform: 'translate(70%,-50%) rotate(-160deg)' }], { duration: IN + 200, easing: 'cubic-bezier(.6,0,.6,1)', fill: 'forwards' })),
      ]);
    },
  },
  // astrolabe rings rush at the camera, a flash of starlight, and we are through
  zoom: {
    async out(t) {
      const bd = el(t, 'tr-back deep'), rings = [0, 1, 2, 3, 4].map((i) => el(t, `tr-zring z${i}`));
      const fl = el(t, 'tr-flash');
      await Promise.all([
        wait(bd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OUT, easing: 'ease-in', fill: 'forwards' })),
        ...rings.map((r, i) => wait(r.animate([{ transform: 'translate(-50%,-50%) scale(.05) rotateX(60deg)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `translate(-50%,-50%) scale(${1.6 - i * .2}) rotateX(${60 - i * 10}deg)`, opacity: .9 }], { duration: OUT, delay: i * 70, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' }))),
        wait(fl.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: OUT + 280, fill: 'forwards' })),
      ]);
    },
    async in(t) {
      const bd = t.querySelector('.tr-back'), fl = t.querySelector('.tr-flash'), rings = [...t.querySelectorAll('.tr-zring')];
      await Promise.all([
        wait(bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: IN * .5, fill: 'forwards' })),
        wait(fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: IN, easing: 'ease-out', fill: 'forwards' })),
        ...rings.map((r, i) => wait(r.animate([{ opacity: .9 }, { transform: `translate(-50%,-50%) scale(${4 - i * .3}) rotateX(20deg)`, opacity: 0 }], { duration: IN, easing: 'ease-out', fill: 'forwards' }))),
      ]);
    },
  },
  // into the Observatory: the night closes softly, fine gold astrolabe rings draw themselves and turn,
  // then the rings widen and fade as the chamber appears. No flash, no rush; slow and quiet like the Last Hour.
  astrolabe: {
    async out(t) {
      const bd = el(t, 'tr-back deep');
      const rings = [[46, 0], [38, 1], [30, 2], [21, 3]].map(([r, i]) => `<circle r="${r}" fill="none" stroke="#e8c77a" stroke-width="${i ? .25 : .4}" stroke-opacity="${.85 - i * .12}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>`).join('');
      const ticks = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, r0 = i % 6 ? 44.5 : 43; return `<line x1="${(Math.cos(a) * r0).toFixed(2)}" y1="${(Math.sin(a) * r0).toFixed(2)}" x2="${(Math.cos(a) * 46).toFixed(2)}" y2="${(Math.sin(a) * 46).toFixed(2)}" stroke="#e8c77a" stroke-width=".25" stroke-opacity=".7"/>`; }).join('');
      const s = el(t, 'tr-astro', `<svg viewBox="-50 -50 100 100" style="width:100%;height:100%;overflow:visible"><defs><radialGradient id="ag"><stop offset="0" stop-color="#f3dca0" stop-opacity=".22"/><stop offset="1" stop-color="#f3dca0" stop-opacity="0"/></radialGradient></defs><circle r="40" fill="url(#ag)"/>${rings}<g class="tk" opacity="0">${ticks}</g><ellipse rx="46" ry="15" fill="none" stroke="#e8c77a" stroke-width=".2" stroke-opacity=".5" transform="rotate(-18)"/>${clockFace()}</svg>`);
      Object.assign(s.style, { position: 'absolute', left: '50%', top: '50%', width: '78vmin', height: '78vmin', transform: 'translate(-50%,-50%)', pointerEvents: 'none' });
      turnClock(s);
      const D = OUT + 900; // a little longer, so the turning clock can be seen
      await Promise.all([
        wait(bd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' })),
        wait(s.animate([{ transform: 'translate(-50%,-50%) rotate(-12deg) scale(.96)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 }], { duration: D, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' })),
        ...[...s.querySelectorAll('circle[pathLength]')].map((c, i) => wait(c.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: D - 200, delay: i * 90, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }))),
        wait(s.querySelector('.tk').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: D - 500, fill: 'forwards' })),
      ]);
    },
    async in(t) {
      const bd = t.querySelector('.tr-back'), s = t.querySelector('.tr-astro');
      await Promise.all([
        wait(bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: IN + 600, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })),
        wait(s.animate([{ transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(8deg) scale(1.35)', opacity: 0 }], { duration: IN + 800, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })),
      ]);
    },
  },
  // the camera follows the golden chain down: darkness rises from below, then slides away upward
  descend: {
    async out(t) {
      const p = el(t, 'tr-pane'), ch = el(t, 'tr-chain');
      await Promise.all([
        wait(p.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: OUT, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' })),
        wait(ch.animate([{ transform: 'translate(-50%,-100%)' }, { transform: 'translate(-50%,0)' }], { duration: OUT, easing: 'ease-in', fill: 'forwards' })),
      ]);
    },
    async in(t) {
      const p = t.querySelector('.tr-pane'), ch = t.querySelector('.tr-chain');
      await Promise.all([
        wait(p.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }], { duration: IN + 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })),
        wait(ch.animate([{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-60%)', opacity: 0 }], { duration: IN + 300, easing: 'ease-out', fill: 'forwards' })),
      ]);
    },
  },
  // ink: pools of darkness spread and merge, then thin away into the cold
  ink: {
    async out(t) {
      const blobs = Array.from({ length: 7 }, (_, i) => { const b = el(t, 'tr-ink'); b.style.left = `${[50, 20, 80, 35, 65, 10, 90][i]}%`; b.style.top = `${[50, 30, 35, 75, 70, 70, 75][i]}%`; return b; });
      await Promise.all(blobs.map((b, i) => wait(b.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: OUT + 300, delay: i * 60, easing: 'cubic-bezier(.3,0,.3,1)', fill: 'forwards' }))));
    },
    async in(t) {
      await Promise.all([...t.querySelectorAll('.tr-ink')].map((b, i) => wait(b.animate([{ opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 0 }], { duration: IN + 700, delay: i * 80, easing: 'ease-in-out', fill: 'forwards' }))));
    },
  },
  // the last hour: a warm bloom of light
  bloom: {
    async out(t) {
      const f = el(t, 'tr-bloom');
      await wait(f.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.2)' }], { duration: OUT + 200, easing: 'ease-in', fill: 'forwards' }));
    },
    async in(t) { await wait(t.querySelector('.tr-bloom').animate([{ opacity: 1 }, { opacity: 0 }], { duration: IN + 800, easing: 'ease-out', fill: 'forwards' })); },
  },
};
KINDS.irisGold = { out: (t) => KINDS.iris.out(t, true), in: (t) => KINDS.iris.in(t) };

// Runs the cover half of a change. Returns a function that runs the reveal half.
export async function coverScene(kind, curtain, reduce) {
  const k = !reduce && KINDS[kind];
  if (!k) { clearTransition(); curtain.classList.remove('open'); await new Promise((r) => setTimeout(r, OUT)); return async () => { curtain.classList.add('open'); }; }
  const t = layer(); curtain.classList.add('open'); // the effect is the cover, not the black curtain
  try { await k.out(t); } catch { /* fall through: reveal still runs */ }
  return async () => { try { await k.in(t); } finally { t.className = ''; t.innerHTML = ''; } };
}
export function clearTransition() { const t = $('#trans'); if (t) { t.className = ''; t.innerHTML = ''; } }
