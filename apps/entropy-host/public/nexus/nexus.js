// THE NEXUS OF ENTROPY: the living clock, the light between the worlds, the dust, the butterfly and the
// short camera move when you enter a world. Plain links stay plain links: every door works without this
// file, and Back/Forward behave as usual. Nothing here reads or writes the shared world.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s) => document.querySelector(s);
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.appendChild(e); return e; };

  /* ───────── the clock: rings, numerals, sky glyphs, brass gears, hands, pendulum, the present moment ───────── */
  const svg = $('.nx-clock-svg');
  const spin = []; // [element, degrees per second]
  if (svg) {
    const defs = el('defs', {}, svg);
    const rg = el('radialGradient', { id: 'nx-face' }, defs);
    el('stop', { offset: '0', 'stop-color': '#2a2350', 'stop-opacity': '.85' }, rg);
    el('stop', { offset: '.7', 'stop-color': '#0d0b18', 'stop-opacity': '.92' }, rg);
    el('stop', { offset: '1', 'stop-color': '#05060b', 'stop-opacity': '.95' }, rg);
    const gg = el('linearGradient', { id: 'nx-brass', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    el('stop', { offset: '0', 'stop-color': '#f6dc95' }, gg); el('stop', { offset: '.5', 'stop-color': '#b7862e' }, gg); el('stop', { offset: '1', 'stop-color': '#5a3a10' }, gg);
    const now = el('radialGradient', { id: 'nx-now' }, defs);
    el('stop', { offset: '0', 'stop-color': '#fff6d8' }, now); el('stop', { offset: '.35', 'stop-color': '#ffd27a', 'stop-opacity': '.9' }, now); el('stop', { offset: '1', 'stop-color': '#ffd27a', 'stop-opacity': '0' }, now);

    // pendulum behind the face
    const pend = el('g', { class: 'nx-pend' }, svg);
    el('line', { x1: 0, y1: 40, x2: 0, y2: 106, stroke: 'url(#nx-brass)', 'stroke-width': 1.4 }, pend);
    el('circle', { cx: 0, cy: 111, r: 7.5, fill: 'url(#nx-brass)', stroke: '#fff0c2', 'stroke-width': .5 }, pend);
    el('circle', { cx: 0, cy: 111, r: 3, fill: '#05060b', 'fill-opacity': .5 }, pend);

    // gears peeking out behind the face (turning against each other)
    const gear = (cx, cy, r, teeth, speed) => {
      const g = el('g', { transform: `translate(${cx} ${cy})` }, svg); const rot = el('g', {}, g);
      let d = ''; const R = r, r0 = r * 0.84;
      for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2, s = Math.PI / teeth;
        [[a - s * .8, r0], [a - s * .42, R], [a + s * .42, R], [a + s * .8, r0]].forEach(([t, rr], j) => { d += `${i || j ? 'L' : 'M'}${(Math.cos(t) * rr).toFixed(2)} ${(Math.sin(t) * rr).toFixed(2)} `; }); }
      el('path', { d: d + 'Z', fill: '#1d150b', stroke: 'url(#nx-brass)', 'stroke-width': 1 }, rot);
      el('circle', { r: r * .58, fill: 'none', stroke: '#8a6326', 'stroke-width': 1 }, rot);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; el('line', { x1: Math.cos(a) * r * .18, y1: Math.sin(a) * r * .18, x2: Math.cos(a) * r * .58, y2: Math.sin(a) * r * .58, stroke: '#8a6326', 'stroke-width': 1.6 }, rot); }
      el('circle', { r: r * .18, fill: '#0b0806', stroke: 'url(#nx-brass)', 'stroke-width': .8 }, rot);
      spin.push([rot, speed]);
    };
    gear(-66, 62, 26, 16, 14); gear(-30, 82, 15, 10, -24.3); gear(70, -58, 22, 14, -12); gear(76, 66, 17, 12, 18);

    // the face
    el('circle', { r: 84, fill: 'url(#nx-face)', stroke: 'url(#nx-brass)', 'stroke-width': 2.2 }, svg);
    el('circle', { r: 79, fill: 'none', stroke: '#e7cf8f', 'stroke-opacity': .35, 'stroke-width': .5 }, svg);

    // outer ring: minute ticks and roman numerals (turns very slowly)
    const outer = el('g', {}, svg);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 75 : 71.5;
      el('line', { x1: (Math.cos(a) * r1).toFixed(2), y1: (Math.sin(a) * r1).toFixed(2), x2: (Math.cos(a) * 78).toFixed(2), y2: (Math.sin(a) * 78).toFixed(2), stroke: '#e7cf8f', 'stroke-opacity': i % 5 ? .45 : .9, 'stroke-width': i % 5 ? .45 : 1 }, outer); }
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2, x = (Math.cos(a) * 63).toFixed(2), y = (Math.sin(a) * 63).toFixed(2);
      const tx = el('text', { x, y, 'font-size': 7.2, transform: `rotate(${i * 30} ${x} ${y})` }, outer); tx.textContent = t; });
    spin.push([outer, 0.6]);

    // middle ring: old sky symbols, turning the other way
    const glyphs = el('g', { class: 'nx-glyphs' }, svg);
    el('circle', { r: 52, fill: 'none', stroke: '#9fb4ff', 'stroke-opacity': .35, 'stroke-width': .5 }, glyphs);
    el('circle', { r: 42, fill: 'none', stroke: '#9fb4ff', 'stroke-opacity': .25, 'stroke-width': .5, 'stroke-dasharray': '1 2.5' }, glyphs);
    ['☉', '☽', '☿', '♀', '♂', '♃', '♄', '✶', '☊', '☋', '⚹', '✦'].forEach((t, i) => {
      const a = (i / 12) * Math.PI * 2, tx = el('text', { x: (Math.cos(a) * 47).toFixed(2), y: (Math.sin(a) * 47).toFixed(2), 'font-size': 6 }, glyphs); tx.textContent = t; });
    spin.push([glyphs, -2.4]);

    // inner astrolabe: a tilted orbit with a travelling light
    const orb = el('g', { transform: 'rotate(-20)' }, svg);
    el('ellipse', { rx: 36, ry: 12, fill: 'none', stroke: '#e7cf8f', 'stroke-opacity': .45, 'stroke-width': .5 }, orb);
    const orbLight = el('circle', { cx: 36, cy: 0, r: 1.6, fill: '#fff3c4' }, orb);

    // hands
    const hh = el('g', {}, svg); el('path', { d: 'M-1.6 6 L0 -30 L1.6 6 Z', fill: 'url(#nx-brass)' }, hh);
    const mh = el('g', {}, svg); el('path', { d: 'M-1 8 L0 -46 L1 8 Z', fill: '#f3dca0' }, mh); el('circle', { cy: -46, r: 1.3, fill: '#fff3c4' }, mh);

    // the present moment: a small golden light at the centre
    const nowG = el('circle', { r: 9, fill: 'url(#nx-now)' }, svg);
    el('circle', { r: 2.4, fill: '#fff6d8' }, svg);

    // motion: one loop for every part; the worlds you hover change its speed
    let rate = 1, target = 1, t0 = performance.now(), angle = 0;
    const base = new Date(); let minutes = base.getHours() * 60 + base.getMinutes();
    const tick = (t) => {
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
      rate += (target - rate) * Math.min(1, dt * 3);
      angle += dt * rate;
      for (const [g, deg] of spin) g.setAttribute('transform', `rotate(${(angle * deg).toFixed(3)})`);
      pend.setAttribute('transform', `rotate(${(Math.sin(angle * 1.6) * 9).toFixed(3)})`);
      const m = minutes + angle * 0.6; // the hands drift slowly from the real time of day
      mh.setAttribute('transform', `rotate(${((m % 60) * 6).toFixed(3)})`);
      hh.setAttribute('transform', `rotate(${(((m / 60) % 12) * 30).toFixed(3)})`);
      const oa = angle * 0.7; orbLight.setAttribute('cx', (Math.cos(oa) * 36).toFixed(2)); orbLight.setAttribute('cy', (Math.sin(oa) * 12).toFixed(2));
      nowG.setAttribute('r', (8 + Math.sin(angle * 2) * 1.6).toFixed(2));
      if (!reduce) requestAnimationFrame(tick);
    };
    if (reduce) tick(performance.now()); else requestAnimationFrame(tick);
    document.querySelectorAll('[data-enter]').forEach((a) => {
      a.addEventListener('pointerenter', () => { target = a.dataset.enter === 'spire' ? 4 : a.dataset.enter === 'abyss' ? 2.5 : 1.8; });
      a.addEventListener('pointerleave', () => { target = 1; });
    });
  }

  /* ───────── the light between the worlds: blue from the Clockspire, gold from the Abyss, meeting in the clock ───────── */
  const streams = $('.nx-streams');
  const gates = { spire: $('.nx-spire .nx-arch'), abyss: $('.nx-abyss .nx-arch'), clock: $('.nx-clock-svg') };
  let paths = null;
  const center = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const layout = () => {
    if (!streams || !gates.spire || !gates.abyss || !gates.clock) return;
    streams.innerHTML = '';
    const defs = el('defs', {}, streams);
    const glow = el('filter', { id: 'nx-glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs); el('feGaussianBlur', { stdDeviation: 3 }, glow);
    const [sx, sy] = center(gates.spire), [ax, ay] = center(gates.abyss), [cx, cy] = center(gates.clock);
    const wide = innerWidth > 1024;
    const d1 = wide ? `M${sx} ${sy} C ${sx + (cx - sx) * .5} ${sy - 80}, ${cx - (cx - sx) * .35} ${cy - 40}, ${cx} ${cy}` : `M${sx} ${sy} Q ${(sx + cx) / 2} ${(sy + cy) / 2 - 40} ${cx} ${cy}`;
    const d2 = wide ? `M${ax} ${ay} C ${ax - (ax - cx) * .5} ${ay - 80}, ${cx + (ax - cx) * .35} ${cy - 40}, ${cx} ${cy}` : `M${ax} ${ay} Q ${(ax + cx) / 2} ${(ay + cy) / 2 - 40} ${cx} ${cy}`;
    const mk = (d, col) => {
      el('path', { d, stroke: col, 'stroke-opacity': .1, 'stroke-width': 1 }, streams);
      return el('path', { d, stroke: col, 'stroke-width': 2.2, 'stroke-linecap': 'round', filter: 'url(#nx-glow)', 'stroke-dasharray': '0 10000', opacity: 0 }, streams);
    };
    paths = { spire: mk(d1, '#7fe9ff'), abyss: mk(d2, '#ffcf7a') };
  };
  const pulse = (which) => {
    const p = paths?.[which]; if (!p) return;
    const L = p.getTotalLength(), seg = Math.min(140, L * 0.3);
    p.animate([{ strokeDasharray: `${seg} ${L + seg}`, strokeDashoffset: seg, opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { strokeDasharray: `${seg} ${L + seg}`, strokeDashoffset: -L, opacity: 0 }],
      { duration: 2600, easing: 'cubic-bezier(.4,0,.2,1)' });
  };
  layout(); addEventListener('resize', () => { clearTimeout(layout.t); layout.t = setTimeout(layout, 150); });
  addEventListener('scroll', () => { clearTimeout(layout.s); layout.s = setTimeout(layout, 100); }, { passive: true });
  if (!reduce) {
    let turn = 0;
    setTimeout(function loop() { pulse(turn++ % 2 ? 'abyss' : 'spire'); setTimeout(loop, 4200 + Math.random() * 2500); }, 1500);
    gates.spire?.parentElement.addEventListener('pointerenter', () => pulse('spire'));
    gates.abyss?.parentElement.addEventListener('pointerenter', () => pulse('abyss'));
  }

  /* ───────── dust: a few slow motes with depth, never a snowstorm ───────── */
  const cv = $('.nx-dust');
  if (cv && !reduce) {
    const c = cv.getContext('2d'); let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; };
    size(); addEventListener('resize', size);
    const motes = Array.from({ length: innerWidth < 700 ? 26 : 48 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, v: 0.004 + Math.random() * 0.01, p: Math.random() * 6.28, gold: Math.random() < 0.6 }));
    let last = performance.now();
    const draw = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      c.clearRect(0, 0, W, H);
      for (const m of motes) {
        m.y -= m.v * dt * m.z; m.p += dt * 0.6; if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        const x = (m.x + Math.sin(m.p) * 0.006) * W, y = m.y * H, r = (0.6 + m.z * 1.6) * dpr, a = 0.25 + m.z * 0.5;
        c.beginPath(); c.arc(x, y, r, 0, 6.283);
        c.fillStyle = m.gold ? `rgba(255, 214, 140, ${a})` : `rgba(160, 220, 255, ${a * 0.8})`;
        c.shadowColor = m.gold ? 'rgba(255, 200, 110, .8)' : 'rgba(127, 233, 255, .8)'; c.shadowBlur = 6 * dpr * m.z; c.fill();
      }
      if (!document.hidden) requestAnimationFrame(draw); else setTimeout(() => requestAnimationFrame(draw), 500);
    };
    requestAnimationFrame(draw);
  }

  /* ───────── the butterfly: rests, then flies to the clock or a gateway; never in the way of a click ───────── */
  const moth = $('.nx-moth');
  if (moth) {
    const spots = () => {
      const pick = (e, fx, fy) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
      return [pick(gates.clock, 0.86, 0.12), pick(gates.clock, 0.12, 0.2), pick(gates.spire, 0.9, 0.08), pick(gates.abyss, 0.1, 0.08), pick($('.nx-title'), 0.78, 0.4)].filter(Boolean);
    };
    let at = 0;
    const place = (i, fly) => {
      const s = spots(); if (!s.length) return; const [x, y] = s[i % s.length];
      const w = moth.offsetWidth; moth.style.transform = `translate(${x - w / 2}px, ${y - w / 2}px)`;
      if (fly) { moth.classList.add('flying'); setTimeout(() => moth.classList.remove('flying'), 3200); }
    };
    moth.style.transition = 'none'; place(0, false); requestAnimationFrame(() => { moth.style.transition = ''; });
    addEventListener('resize', () => place(at, false));
    if (!reduce) setTimeout(function wander() { at = (at + 1 + Math.floor(Math.random() * 3)) % 5; place(at, true); setTimeout(wander, 9000 + Math.random() * 6000); }, 5000);
  }

  /* ───────── entering: a short camera move toward the chosen door, a soft sound, then the real link ───────── */
  const SOUND = { spire: '/story/audio/sfx/watch.mp3', abyss: '/story/audio/sfx/coins.mp3', clock: '/story/audio/sfx/glow.mp3' };
  document.querySelectorAll('[data-enter]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce) return;
      e.preventDefault();
      const kind = a.dataset.enter, href = a.href;
      // a soft sound that fades out before the page changes, so it never cuts off
      if (localStorage.getItem('entropy.story.sound') !== 'off') {
        try { const s = new Audio(SOUND[kind]); s.volume = 0.32; s.play().catch(() => {}); const t0 = performance.now();
          const f = setInterval(() => { const t = performance.now() - t0; if (t > 480) s.volume = Math.max(0, 0.32 * (1 - (t - 480) / 260)); if (t > 760) clearInterval(f); }, 30); } catch { /* no sound: fine */ }
      }
      // the Turning: the night of the chosen world closes in softly with the gold clockwork ring (same as in the worlds)
      const to = kind === 'abyss' ? 'to-abyss' : 'to-spire';
      const veil = document.createElement('div'); veil.className = `world-portal ${to}`; veil.setAttribute('aria-hidden', 'true');
      veil.innerHTML = '<img class="wp-ring" src="/portal-ring.svg" alt="">'; document.body.appendChild(veil);
      try { sessionStorage.setItem('entropy.crossing', JSON.stringify({ kind: to, at: Date.now() })); } catch { /* storage off */ }
      setTimeout(() => { location.href = href; }, 760);
    });
  });
  // warm both worlds once the Nexus is idle, so a crossing opens from the cache (no long dark wait)
  if (!navigator.webdriver) setTimeout(() => ['/clockspire/', '/gilded-abyss/'].forEach((base) => {
    fetch(base, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : '')).then((html) => {
      for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]+\.(?:js|css|webp|jpg|png|svg))"/g)) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = m[1]; document.head.appendChild(l); }
    }).catch(() => {});
  }), 3000);
  // coming back with Back: the page may be restored from the cache with the veil still drawn; take it away
  addEventListener('pageshow', (e) => { if (e.persisted) document.querySelectorAll('.world-portal:not(.arrive)').forEach((v) => v.remove()); });

  // arriving here from a world: the ring that closed over it opens over the Nexus
  try {
    const raw = sessionStorage.getItem('entropy.crossing'); sessionStorage.removeItem('entropy.crossing');
    const c = raw && JSON.parse(raw);
    if (c && /^to-(spire|abyss|threshold)$/.test(c.kind) && Date.now() - c.at < 5000 && !reduce) {
      const v = document.createElement('div'); v.className = `world-portal arrive ${c.kind}`; v.setAttribute('aria-hidden', 'true');
      v.innerHTML = '<img class="wp-ring" src="/portal-ring.svg" alt="">'; document.body.appendChild(v); setTimeout(() => v.remove(), 1600);
    }
  } catch { /* storage off */ }
})();
