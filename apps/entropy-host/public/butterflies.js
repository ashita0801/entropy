/*
 * ENTROPY butterflies (owner): small living accents that flutter across the page and rest on edges.
 * One gold butterfly in the Gilded Abyss; on the home page one Clockspire (cyan), one Gilded (gold)
 * and one mixed. Purely visual: nothing is recorded. Off with reduced motion and in automated browsers.
 *
 * Use: <script src="/butterflies.js" data-butterflies="spire,gold,mixed" defer></script>
 * or window.entropyButterflies.start(['gold']).
 */
(function () {
  if (window.entropyButterflies) return;
  var THEMES = {
    spire: { a: '#7ff6ff', b: '#1f6dff', edge: '#06213f', glow: 'rgba(0, 240, 255, 0.55)' },
    gold: { a: '#ffe6a3', b: '#d98a1c', edge: '#4a1208', glow: 'rgba(255, 196, 110, 0.55)' },
    mixed: { a: '#7ff6ff', b: '#ffb347', edge: '#2a1440', glow: 'rgba(200, 170, 255, 0.5)' },
  };
  var SEATS = '.panel, .nx-plate, .nx-title, .nx-clock-label, .world-plaque, .place-header h1, .realm-scene h1';
  var n = 0;

  function css() {
    if (document.getElementById('bf-style')) return;
    var s = document.createElement('style');
    s.id = 'bf-style';
    s.textContent =
      '.bf{position:absolute;left:0;top:0;width:34px;height:30px;z-index:90;pointer-events:none;will-change:transform;}' +
      '.bf svg{width:100%;height:100%;overflow:visible;}' +
      '.bf .bf-l,.bf .bf-r{transform-box:fill-box;}' +
      '.bf .bf-l{transform-origin:100% 50%;}.bf .bf-r{transform-origin:0% 50%;}' +
      '.bf.flying .bf-l,.bf.flying .bf-r{animation:bf-flap .16s ease-in-out infinite alternate;}' +
      '.bf.resting .bf-l,.bf.resting .bf-r{animation:bf-rest 3.2s ease-in-out infinite;}' +
      '@keyframes bf-flap{from{transform:scaleX(1)}to{transform:scaleX(.18)}}' +
      '@keyframes bf-rest{0%,70%,100%{transform:scaleX(.55)}80%{transform:scaleX(1)}90%{transform:scaleX(.4)}}';
    document.head.appendChild(s);
  }

  function svg(t, id) {
    var g = 'bfg' + id;
    var wing = 'fill="url(#' + g + ')" stroke="' + t.edge + '" stroke-width="1.2"';
    return (
      '<svg viewBox="-34 -30 68 60" aria-hidden="true" style="filter:drop-shadow(0 0 6px ' + t.glow + ')">' +
      '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + t.a + '"/><stop offset="1" stop-color="' + t.b + '"/></linearGradient></defs>' +
      '<g class="bf-l"><path d="M-2 -2 C-14 -30 -34 -24 -30 -8 C-28 0 -16 2 -2 0 Z" ' + wing + '/>' +
      '<path d="M-2 1 C-16 4 -26 14 -18 22 C-12 27 -4 16 -2 4 Z" ' + wing + '/>' +
      '<circle cx="-20" cy="-12" r="2.6" fill="' + t.edge + '" opacity=".55"/></g>' +
      '<g class="bf-r"><path d="M2 -2 C14 -30 34 -24 30 -8 C28 0 16 2 2 0 Z" ' + wing + '/>' +
      '<path d="M2 1 C16 4 26 14 18 22 C12 27 4 16 2 4 Z" ' + wing + '/>' +
      '<circle cx="20" cy="-12" r="2.6" fill="' + t.edge + '" opacity=".55"/></g>' +
      '<ellipse cx="0" cy="2" rx="2" ry="11" fill="' + t.edge + '"/>' +
      '<path d="M-1 -8 C-4 -16 -7 -19 -9 -20 M1 -8 C4 -16 7 -19 9 -20" stroke="' + t.edge + '" stroke-width="1" fill="none"/>' +
      '</svg>'
    );
  }

  /** A visible edge to rest on (page coordinates), or null to keep fluttering in the open. */
  function seat() {
    if (Math.random() < 0.35) return null;
    var H = window.innerHeight;
    var list = Array.prototype.filter.call(document.querySelectorAll(SEATS), function (el) {
      var r = el.getBoundingClientRect();
      return r.width > 90 && r.top > H * 0.12 && r.top < H * 0.9;
    });
    var el = list[Math.floor(Math.random() * list.length)];
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { x: window.scrollX + r.left + 20 + Math.random() * (r.width - 74), y: window.scrollY + r.top - 26 };
  }

  function open() {
    var W = document.documentElement.clientWidth;
    var H = window.innerHeight;
    return { x: window.scrollX + (0.05 + Math.random() * 0.88) * W, y: window.scrollY + (0.1 + Math.random() * 0.75) * H };
  }

  function make(theme) {
    var t = THEMES[theme] || THEMES.gold;
    var el = document.createElement('div');
    el.className = 'bf flying';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = svg(t, n++);
    document.body.appendChild(el);
    var p = open();
    var heading = 0;
    function place(x, y, tilt) {
      el.style.transform = 'translate(' + (x - 17) + 'px,' + (y - 15) + 'px) rotate(' + tilt + 'deg)';
    }
    place(p.x, p.y, 0);
    function flyTo() {
      if (!el.isConnected) return;
      var target = seat();
      var resting = Boolean(target);
      if (!target) target = open();
      var from = { x: p.x, y: p.y };
      var dist = Math.hypot(target.x - from.x, target.y - from.y);
      var dur = Math.min(9000, Math.max(2500, dist * 9));
      // a lazy curve with a flutter on top, the way real butterflies wander
      var cx = (from.x + target.x) / 2 + (Math.random() - 0.5) * 300;
      var cy = Math.min(from.y, target.y) - 60 - Math.random() * 120;
      var t0 = performance.now();
      el.className = 'bf flying';
      function step(now) {
        if (!el.isConnected) return;
        var k = Math.min(1, (now - t0) / dur);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        var x = (1 - e) * (1 - e) * from.x + 2 * (1 - e) * e * cx + e * e * target.x;
        var y = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * cy + e * e * target.y;
        var wob = k < 1 ? Math.sin(now / 130) * 6 * (1 - e) : 0;
        heading = Math.max(-25, Math.min(25, (x - p.x) * 4));
        p = { x: x, y: y + wob };
        place(p.x, p.y, k < 1 ? heading : 0);
        if (k < 1) requestAnimationFrame(step);
        else {
          p = { x: target.x, y: target.y };
          el.className = resting ? 'bf resting' : 'bf flying';
          setTimeout(flyTo, resting ? 4000 + Math.random() * 7000 : 200);
        }
      }
      requestAnimationFrame(step);
    }
    setTimeout(flyTo, 600 + Math.random() * 2400);
    return el;
  }

  function start(themes) {
    if (navigator.webdriver) return [];
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
    css();
    return themes.map(make);
  }

  window.entropyButterflies = { start: start };
  var me = document.currentScript;
  var auto = me && me.getAttribute('data-butterflies');
  if (auto) {
    var go = function () { start(auto.split(',').map(function (s) { return s.trim(); }).filter(Boolean)); };
    if (document.body) go();
    else document.addEventListener('DOMContentLoaded', go);
  }
})();
