/*
 * ENTROPY glimmers (owner P.S.): tiny stars and motes of light glowing softly all over the page.
 * They breathe slowly (never flash), drift a little, and let every click through. Themes:
 * spire (cool blue-white), gold (warm amber), mixed (both). Fewer on phones. With reduced motion
 * they stay still. Purely visual. Not shown in automated browsers.
 *
 * Use: <script src="/glimmers.js" data-glimmers="mixed" defer></script>
 */
(function () {
  if (window.entropyGlimmers || navigator.webdriver) return;
  var COLORS = {
    spire: ['#bfe9ff', '#7fd6ff', '#e6f4ff'],
    gold: ['#ffe2a0', '#ffc46e', '#fff1cf'],
    mixed: ['#bfe9ff', '#ffe2a0', '#d9c8ff', '#fff1cf'],
  };
  function start(theme) {
    if (document.getElementById('glimmers')) return;
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var colors = COLORS[theme] || COLORS.mixed;
    var css = document.createElement('style');
    css.textContent =
      '#glimmers{position:fixed;inset:0;z-index:2;pointer-events:none;overflow:hidden;mix-blend-mode:screen}' +
      '#glimmers i{position:absolute;border-radius:50%;opacity:.25;will-change:opacity,transform;' +
      'animation:gl-breathe var(--d) ease-in-out var(--w) infinite alternate,gl-drift var(--m) ease-in-out var(--w) infinite alternate}' +
      '#glimmers i.gl-star{border-radius:0;background:none!important;width:var(--s);height:var(--s)}' +
      '#glimmers i.gl-star::before,#glimmers i.gl-star::after{content:"";position:absolute;left:50%;top:50%;background:var(--c);border-radius:1px;translate:-50% -50%}' +
      '#glimmers i.gl-star::before{width:100%;height:1.5px}#glimmers i.gl-star::after{width:1.5px;height:100%}' +
      '@keyframes gl-breathe{from{opacity:.12}to{opacity:var(--o)}}' +
      '@keyframes gl-drift{from{transform:translate3d(0,0,0)}to{transform:translate3d(var(--x),var(--y),0)}}' +
      '@media (prefers-reduced-motion: reduce){#glimmers i{animation:none;opacity:.45}}' +
      '@media (prefers-contrast: more){#glimmers{display:none}}';
    document.head.appendChild(css);
    var box = document.createElement('div');
    box.id = 'glimmers';
    box.setAttribute('aria-hidden', 'true');
    var n = window.innerWidth < 640 ? 18 : 38;
    for (var i = 0; i < n; i++) {
      var g = document.createElement('i');
      var c = colors[i % colors.length];
      // owner: keep the little cross-shaped stars among the dots ("it gives a feeling of space")
      var star = i % 7 === 0;
      var s = star ? 7 + Math.random() * 5 : 1.5 + Math.random() * 2.2;
      g.className = star ? 'gl-star' : '';
      g.style.cssText =
        'left:' + (Math.random() * 100).toFixed(2) + '%;top:' + (Math.random() * 100).toFixed(2) + '%;' +
        'width:' + s + 'px;height:' + s + 'px;background:' + c + ';' +
        'box-shadow:0 0 ' + (s * 3).toFixed(1) + 'px ' + (s * 0.8).toFixed(1) + 'px ' + c + ';' +
        '--c:' + c + ';--s:' + s + 'px;--o:' + (0.5 + Math.random() * 0.45).toFixed(2) + ';' +
        '--d:' + (3 + Math.random() * 4).toFixed(1) + 's;--m:' + (14 + Math.random() * 16).toFixed(1) + 's;' +
        '--w:' + (-Math.random() * 10).toFixed(1) + 's;--x:' + ((Math.random() - 0.5) * 30).toFixed(0) + 'px;--y:' + (-10 - Math.random() * 25).toFixed(0) + 'px';
      if (star && !still) g.style.filter = 'drop-shadow(0 0 4px ' + c + ')';
      box.appendChild(g);
    }
    document.body.appendChild(box);
  }
  window.entropyGlimmers = { start: start };
  var me = document.currentScript;
  var theme = me && me.getAttribute('data-glimmers');
  if (theme) {
    if (document.body) start(theme);
    else document.addEventListener('DOMContentLoaded', function () { start(theme); });
  }
})();
