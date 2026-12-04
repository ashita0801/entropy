import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { Places } from './places';
import { actReplayable, playActOnce, STORY_ACTS, storyHref, travelThroughStory } from './storyActs';
import './world.css';
import './worldnav.css';

export type RealmId = 'clockspire' | 'gilded-abyss';

/** Every destination in the world, for the map. Paths are on the shared host origin. */
const WORLD = {
  threshold: { name: 'The Threshold', path: '/', realm: 'host' },
  clockspire: [
    { id: 'sanctum', name: 'The Clockspire Sanctum', path: '/clockspire/' },
    { id: 'archive', name: 'The Hollow Archive', path: '/clockspire/archive' },
    { id: 'drifters', name: 'The Drifter Grounds', path: '/clockspire/drifters' },
    { id: 'focus', name: 'The Chamber of Focus', path: '/clockspire/focus' },
  ],
  abyss: [
    { id: 'hall', name: 'The Treasury Hall', path: '/gilded-abyss/' },
    { id: 'ledger', name: 'The Ledger Chamber', path: '/gilded-abyss/ledger' },
    { id: 'contracts', name: 'The Golden Contracts', path: '/gilded-abyss/contracts' },
  ],
  observatory: { name: 'The Observatory of Turning' },
  final: { name: 'The Final Chamber', path: '/clockspire/final-chamber' },
} as const;

const REALM_NAME: Record<RealmId, string> = { clockspire: 'Clockspire', 'gilded-abyss': 'Gilded Abyss' };

function reduced(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Hand-off between pages for a crossing (shared with the Nexus home page's nexus.js). */
const ARRIVE_KEY = 'entropy.crossing';
/** The crossing that brought us here, if it happened in the last few seconds. Read once, then cleared. */
function arriving(): string | undefined {
  if (typeof window === 'undefined' || reduced()) return undefined;
  try {
    const raw = sessionStorage.getItem(ARRIVE_KEY);
    sessionStorage.removeItem(ARRIVE_KEY);
    if (!raw) return undefined;
    const { kind, at } = JSON.parse(raw) as { kind?: string; at?: number };
    return typeof kind === 'string' && /^to-(spire|abyss|threshold)$/.test(kind) && typeof at === 'number' && Date.now() - at < 5000 ? kind : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Owner 2026-12-04: the crossing showed a long dark wait while the other world loaded. Once this page
 * is idle, quietly fetch the other world's page and its files, so the crossing opens from the cache.
 * Same origin, nothing new is sent anywhere; a failure only means a slower crossing.
 */
const warmed = new Set<string>();
function warmWorld(base: string): void {
  if (warmed.has(base) || typeof fetch === 'undefined' || typeof document === 'undefined') return;
  warmed.add(base);
  fetch(base, { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((html) => {
      for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]+\.(?:js|css|webp|jpg|png|svg))"/g)) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = m[1]!;
        document.head.appendChild(link);
      }
    })
    .catch(() => undefined);
}

/** A short sound for the crossing, faded out before the page changes so it never cuts off. Quiet; skipped if muted. */
const CROSSING_SOUND: Record<string, string> = { 'to-spire': '/story/audio/sfx/watch.mp3', 'to-abyss': '/story/audio/sfx/coins.mp3', 'to-threshold': '/story/audio/sfx/glow.mp3' };
function crossingSound(kind: string): void {
  try {
    if (localStorage.getItem('entropy.story.sound') === 'off') return; // the visitor pressed Mute
    const a = new Audio(CROSSING_SOUND[kind]);
    a.volume = 0.32;
    void a.play().catch(() => undefined);
    const start = performance.now();
    const fade = window.setInterval(() => {
      const t = performance.now() - start;
      if (t > 480) a.volume = Math.max(0, 0.32 * (1 - (t - 480) / 260));
      if (t > 760) window.clearInterval(fade);
    }, 30);
  } catch {
    /* no audio: the crossing still works */
  }
}

/**
 * The world's navigation, in-world: a brass plaque naming where you stand, an illustrated map of
 * every destination (the Threshold, both realms and their chambers, the Observatory between them,
 * the Final Chamber below), and doorways at the foot of each place to its neighbours. Places in
 * this realm open in place (history and URL kept); the other realm is reached through a portal,
 * a full page change on the same origin, so the two apps stay independent. Navigation never
 * changes world state.
 */
export function WorldNav({ realm, places, part = 'plaque' }: { realm: RealmId; places: Places; part?: 'plaque' | 'doorways' }) {
  const [open, setOpen] = useState(false);
  const [portal, setPortal] = useState<string>();
  // Arriving through a crossing: the ring that closed over the last page opens over this one (plaque part only).
  const [arrive, setArrive] = useState<string | undefined>(() => (part === 'plaque' ? arriving() : undefined));
  useEffect(() => {
    if (!arrive) return undefined;
    const t = window.setTimeout(() => setArrive(undefined), 1600);
    return () => window.clearTimeout(t);
  }, [arrive]);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // Warm the other world a few seconds after this one has settled (plaque part only, real browsers only).
  useEffect(() => {
    if (part !== 'plaque' || typeof window === 'undefined' || navigator.webdriver) return undefined;
    const t = window.setTimeout(() => warmWorld(realm === 'clockspire' ? '/gilded-abyss/' : '/clockspire/'), 4000);
    return () => window.clearTimeout(t);
  }, [part, realm]);

  // Back from The Last Hour (#map): open the map the visitor asked for.
  useEffect(() => {
    if (part !== 'plaque' || window.location.hash !== '#map') return;
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    setOpen(true);
  }, [part]);

  // Coming back with the browser's Back button restores this page from memory, portal still drawn over it:
  // clear it, so the page is usable again.
  useEffect(() => {
    const back = () => setPortal(undefined);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    dialog.current?.querySelector<HTMLElement>('[aria-current="page"], a, button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        opener.current?.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  /** In this realm: travel in place. Elsewhere: through the portal. */
  const follow = (event: MouseEvent<HTMLAnchorElement>, path: string, placeId?: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    setOpen(false);
    // The first time: the place's story act plays on the way (not the act of the realm you are in).
    if (travelThroughStory(path, realm === 'clockspire' ? 'clockspire' : 'abyss')) return;
    if (placeId && places.all.some((p) => p.id === placeId)) {
      places.go(placeId);
      return;
    }
    if (reduced()) {
      window.location.assign(path);
      return;
    }
    const kind = path.startsWith('/gilded') ? 'to-abyss' : path.startsWith('/clockspire') ? 'to-spire' : 'to-threshold';
    setPortal(kind);
    crossingSound(kind);
    // the page on the other side opens with the same ring (see `arriving`)
    try { sessionStorage.setItem(ARRIVE_KEY, JSON.stringify({ kind, at: Date.now() })); } catch { /* storage off: no reveal, still works */ }
    window.setTimeout(() => window.location.assign(path), 760);
  };

  const here = places.current.id;
  const observatoryPath = realm === 'clockspire' ? '/clockspire/observatory' : '/gilded-abyss/observatory';
  const marker = (name: string, path: string, placeId: string | undefined, cls: string, at?: readonly [number, number]) => {
    const current = placeId !== undefined && placeId === here && places.all.some((p) => p.id === placeId);
    return (
      <a
        key={path}
        href={path}
        className={`wm-marker ${cls}${current ? ' wm-here' : ''}`}
        aria-current={current ? 'page' : undefined}
        onClick={(e) => follow(e, path, placeId)}
        // placed on the painted map: x / y of the label in the 1672 × 941 artwork
        style={at ? { left: `${(at[0] / 1672) * 100}%`, top: `${(at[1] / 941) * 100}%` } : undefined}
      >
        <span className="wm-dot" aria-hidden="true" />
        <span className="wm-name">{name}</span>
        {current && <span className="wm-you">You are here</span>}
      </a>
    );
  };
  const siblings = places.all.filter((p) => p.id !== here);

  if (part === 'doorways') return doorways();
  return (
    <>
      {arrive && !portal && (
        <div className={`world-portal arrive ${arrive}`} aria-hidden="true">
          <img className="wp-ring" src="/portal-ring.svg" alt="" />
        </div>
      )}
      <nav className={`world-plaque realm-${realm}`} aria-label="Where you are">
        <a className="plaque-realm" href="/" onClick={(e) => follow(e, '/')} title="Return to the Threshold">
          ENTROPY
        </a>
        <span className="plaque-sep" aria-hidden="true">·</span>
        <span className="plaque-place">
          <span className="plaque-realm-name">{REALM_NAME[realm]}</span>
          <strong>{places.current.name}</strong>
        </span>
        <button
          ref={opener}
          type="button"
          className="plaque-map"
          aria-haspopup="dialog"
          aria-expanded={open}
          // the first time: The Last Hour plays, then the visitor comes back with the map open
          // Owner (video 2026-12-04): not in the Final Chamber; its own films already include The Last Hour,
          // so the map button there only opens the map (no second film, no surprise return with the map).
          onClick={() => (places.current.id !== 'final' && playActOnce('ending', `${window.location.pathname}#map`)) || setOpen(true)}
        >
          World map
        </button>
      </nav>

      {open && (
        <div className="world-map" role="dialog" aria-modal="true" aria-label="Map of the world" ref={dialog}>
          <button type="button" className="wm-close" onClick={() => setOpen(false)}>
            Close map
          </button>
          <div className="wm-sky" aria-hidden="true" />
          <p className="wm-motto">One engine. Two worlds. One timeline. Every choice has a consequence.</p>
          <h2 className="wm-title">The World of Entropy</h2>
          {/* The owner's painted map (images/world-map), with each place a label at its island. */}
          <div
            className="wm-board"
            onPointerMove={(e) => {
              // a soft lantern follows the cursor and lights the part of the world under it
              const r = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
              e.currentTarget.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
            }}
          >
            <span className="wm-light" aria-hidden="true" />
            <img className="wm-art" src="/map/world-map.jpg" alt="" width={1672} height={940} draggable={false} />
          {/* The painted pathways, traced: a slow pulse of light runs along each one (directive §5). */}
          <svg className="wm-paths" viewBox="0 0 1672 940" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            {[
              'M838 158 L838 233',
              'M612 423 C540 418 480 410 432 402 C400 380 360 345 345 320 C330 290 325 265 316 240',
              'M432 402 C410 440 395 470 385 503 C375 540 365 570 355 597',
              'M1055 423 C1120 418 1180 412 1222 410 C1255 390 1285 368 1295 348 C1310 315 1335 290 1360 272',
              'M1222 410 C1245 450 1265 490 1285 523',
              'M838 492 L838 655',
            ].map((d, i) => (
              <path key={i} d={d} pathLength={1000} className={`wm-pulse wm-pulse-${i}`} />
            ))}
          </svg>
            <span className="wm-region wm-region-spire" aria-hidden="true">The Clockspire</span>
            <span className="wm-region wm-region-abyss" aria-hidden="true">The Gilded Abyss</span>
            <nav className="wm-places" aria-label="Places">
              {marker(WORLD.threshold.name, '/', undefined, 'wm-threshold', [744, 169])}
              {WORLD.clockspire.map((p, i) =>
                marker(p.name, p.path, realm === 'clockspire' ? p.id : undefined, 'wm-spire', ([[18, 218], [18, 409], [18, 608], [18, 757]] as const)[i]),
              )}
              {marker(WORLD.observatory.name, observatoryPath, 'observatory', 'wm-heart', [665, 492])}
              {WORLD.abyss.map((p, i) =>
                marker(p.name, p.path, realm === 'gilded-abyss' ? p.id : undefined, 'wm-abyss', ([[1388, 246], [1388, 441], [1388, 692]] as const)[i]),
              )}
              {marker(WORLD.final.name, WORLD.final.path, realm === 'clockspire' ? 'final' : undefined, 'wm-final', [722, 878])}
            </nav>
          </div>
          <div className="wm-footer">
            <nav className="wm-acts" aria-label="Watch an act of the story">
              <span className="wm-acts-title">Watch again</span>
              {STORY_ACTS.filter((act) => actReplayable(act.id)).map((act) => (
                // watched from the map, the film comes back to the map (#map reopens it)
                <a key={act.id} className="wm-act" href={storyHref(act, `${places.href(here)}#map`)}>
                  {act.name}
                </a>
              ))}
            </nav>
          </div>
          <p className="wm-history">
            <span>One history runs beneath every place. Travelling changes nothing in it.</span>
          </p>
        </div>
      )}

      {portal && (
        <div className={`world-portal ${portal}`} aria-hidden="true">
          <img className="wp-ring" src="/portal-ring.svg" alt="" />
        </div>
      )}
    </>
  );

  function doorways() {
    return (
    <>
      {portal && (
        <div className={`world-portal ${portal}`} aria-hidden="true">
          <img className="wp-ring" src="/portal-ring.svg" alt="" />
        </div>
      )}
      <nav className="world-doorways" aria-label="Doorways from here">
        <p className="doorways-kicker">Doorways from {places.current.name}</p>
        {siblings.map((p) => (
          <a
            key={p.id}
            href={places.href(p.id)}
            className={`doorway door-${p.id}`}
            style={{ ['--door' as string]: `url(/doors/${p.id}.jpg)` }}
            onClick={(e) => follow(e, places.href(p.id), p.id)}
          >
            <span className="door-arch" aria-hidden="true" />
            <span className="door-name">{p.name}</span>
            <span className="door-purpose">{p.purpose}</span>
          </a>
        ))}
        <a
          href={realm === 'clockspire' ? '/gilded-abyss/' : '/clockspire/'}
          className="doorway door-portal"
          style={{ ['--door' as string]: `url(/doors/${realm === 'clockspire' ? 'abyss' : 'sanctum'}.jpg)` }}
          onClick={(e) => follow(e, realm === 'clockspire' ? '/gilded-abyss/' : '/clockspire/')}
        >
          <span className="door-arch" aria-hidden="true" />
          <span className="door-name">{realm === 'clockspire' ? 'Descend to the Gilded Abyss' : 'Ascend to the Clockspire'}</span>
          <span className="door-purpose">{realm === 'clockspire' ? 'The treasury, its ledger and its contracts.' : 'Your hours, your tasks and the Drifters.'}</span>
        </a>
      </nav>
    </>
  );
  }
}
