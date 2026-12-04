// Runs in <head> before the page paints (an external file: the app's security policy blocks inline scripts).
// Owner: a film opened for a later scene must never flash the Kiroween welcome screen or its ghosts.
// The Prologue (s01) and the whole story keep it.
(() => {
  const params = new URLSearchParams(location.search);
  const s = params.get('scene');
  if (s && s !== 's01') document.documentElement.classList.add('later-scene');

  // Owner (lag from film back to the app): while the film plays, quietly fetch the page it returns to
  // and that page's own script and style files, so the app opens from cache. Never blocks, never throws.
  const ret = params.get('return');
  if (!ret || !/^\/(?!\/)/.test(ret)) return;
  const prefetch = (href) => {
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.href = href;
    document.head.appendChild(l);
  };
  const go = () => {
    const page = ret.split('#')[0];
    fetch(page, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => {
        for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]+\.(?:js|css))"/g)) prefetch(m[1]);
      })
      .catch(() => undefined);
  };
  addEventListener('load', () => setTimeout(go, 4000), { once: true });
})();
